// The hits as a test knows them, and the small band as it hears it: what the
// page gives to the browser's sound machine, stroke by stroke, each with the
// instrument that plays it and the key it comes out at.

import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { chartOf, readBook } from '../src/engine/charts/book';
import {
  barsOf,
  beatOf,
  chartChord,
  tempoOf,
  type BarSpan,
  type Chart,
} from '../src/engine/charts/chart';
import { readKit } from '../src/engine/charts/kit';
import type { Chord } from '../src/engine/music/chords';
import type { Sounded } from './ear';

const from = (path: string) => readFileSync(new URL(`../borrowed/${path}`, import.meta.url));

export const BOOK = readBook(from('billboard/charts.txt').toString());

export interface Hit {
  id: string;
  chart: Chart;
  bars: BarSpan[];
  /** Beats a minute. */
  tempo: number;
  /** How long a beat and an eighth note are, in seconds. */
  beat: number;
  eighth: number;
}

export function hit(id: string): Hit {
  const chart = chartOf(BOOK.find((one) => one.id === id)!);
  const tempo = tempoOf(chart)!;
  const beat = 60 / tempo;
  return { id, chart, bars: barsOf(chart), tempo, beat, eighth: beat / beatOf(chart.meter) };
}

/** The chord that stands at an eighth note of the song. */
export function chordAt(bars: readonly BarSpan[], eighth: number): Chord | null {
  const span = bars
    .flatMap(({ spans }) => spans)
    .find((one) => eighth >= one.from - 1e-3 && eighth < one.from + one.long - 1e-3);
  return span?.symbol ? chartChord(span.symbol) : null;
}

/** How high the recordings of the bass and the piano were measured to be. */
const HIGH = { bass: 33.93, rhodes3: 50.04, rhodes4: 62.05 };
const kit = readKit(new Uint8Array(from('drums/sounds.bin')));
/** What the band plays with, each with its length and how strong it is on the whole: by both it is told. */
const PLAYED = (['kick', 'snare', 'hat', 'open', 'bass', 'rhodes3', 'rhodes4'] as const).map(
  (name) => {
    const { samples } = kit.get(name)!;
    const level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    return { name, samples: samples.length, level };
  },
);

export interface Heard {
  /** On the page's audio clock, in seconds. */
  at: number;
  /** When it was handed over: up to some seconds before it sounds. */
  made: number;
  /** When it is let go. Null for what fades by itself. */
  ended: number | null;
  /** How many times as fast as it was recorded it is played. */
  rate: number;
  by: 'drums' | 'bass' | 'piano';
  sound: string;
  /** Which key it comes out at. 0 for a drum. */
  midi: number;
}

/** What the band has played, or is about to play: the page hands it over some seconds before. */
export const bandIn = ({ strokes }: Sounded): Heard[] =>
  strokes.map(({ samples, level, ...how }) => {
    const sound =
      PLAYED.find((one) => one.samples === samples && Math.abs(one.level / level - 1) < 1e-3)
        ?.name ?? `a sound of ${samples} samples`;
    const high = sound in HIGH ? HIGH[sound as keyof typeof HIGH] : null;
    if (high === null) return { ...how, by: 'drums', sound, midi: 0 };
    const midi = Math.round((high + 12 * Math.log2(how.rate)) * 100) / 100;
    return { ...how, by: sound === 'bass' ? 'bass' : 'piano', sound, midi };
  });

/** The band begins so long after it was asked to, or the count before it. */
const AT_ONCE = 0.12;

/**
 * What it plays since it began anew, with a count or without. Something of what it had played before may
 * still be among what was handed over.
 */
export function sinceItBegan(all: Sounded): Heard[] {
  const heard = bandIn(all);
  // Only at a beginning is something handed over just before it sounds.
  const soon = heard.filter(({ at, made }) => at - made < 2 * AT_ONCE);
  const begun =
    all.clicks.length > 0
      ? all.clicks[0]! - AT_ONCE - 0.005
      : Math.min(...soon.map(({ made }) => made));
  return heard.filter(({ made }) => made >= begun);
}

export interface Lit {
  /** On the page's audio clock, in seconds. */
  at: number;
  /** Counted from 0, or -1 while nothing sounds. */
  bar: number;
  chord: string;
  /** The chord after it. */
  then: string;
  /** Which beat of the bar, from 0, or -1. */
  beat: number;
  /** The first bar and the last of those that stand in front. */
  shown: string;
  /** In the song itself: the bar that is lit, and which of its chords. */
  hill: string;
}

/** What is lit, frame by frame for some seconds. Needs the room (see room.ts), whose clock it reads. */
export const watchLight = (page: Page, seconds: number): Promise<Lit[]> =>
  page.evaluate(
    (long) =>
      new Promise<Lit[]>((resolve) => {
        const seen: Lit[] = [];
        const clock = (window as unknown as { __audioNow: () => number | null }).__audioNow;
        const begun = performance.now();
        const look = () => {
          const dock = document.querySelector('[data-testid=chart-now]');
          const bar = dock?.getAttribute('data-bar');
          const textOf = (what: string) => dock?.querySelector(what)?.textContent ?? '';
          const placeIn = (all: string, one: string, near: ParentNode | null | undefined) =>
            [...(near?.querySelectorAll(all) ?? [])].findIndex((it) => it.matches(one));
          const its = dock?.querySelector('.dock-piece')?.querySelectorAll('[data-bar]') ?? [];
          const lit = document.querySelector('[data-testid=landscape] .chart-bar.now');
          seen.push({
            at: clock() ?? 0,
            bar: bar ? Number(bar) : -1,
            chord: textOf('.now-one b'),
            then: textOf('.now-next b'),
            beat: placeIn('.now-beats span', '.on', dock),
            shown: [its[0], its[its.length - 1]]
              .map((one) => one?.getAttribute('data-bar') ?? '')
              .join('-'),
            hill: lit ? `${lit.getAttribute('data-bar')}:${placeIn('.hill', '.sounds', lit)}` : '',
          });
          if (performance.now() - begun < long * 1000) requestAnimationFrame(look);
          else resolve(seen);
        };
        look();
      }),
    seconds,
  );
