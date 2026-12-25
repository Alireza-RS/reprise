// Hands for the rap flow lab: a verse, and the taps on it and on its beat, each
// at its own moment and none of them quite on time.

import { expect, type Page } from '@playwright/test';
import { dice } from '../src/engine/random';
import type { Flow } from '../src/engine/flow/flow';
import type { TimedAction } from './helpers';

export const take = (page: Page) => page.getByTestId('flow-take');
export const sheet = (page: Page) => page.getByTestId('flow-sheet');
export const grid = (page: Page) => page.getByTestId('flow-grid');

/** Waits until the page that takes a verse down has come so far. */
export const stage = (page: Page, name: string) =>
  expect(take(page)).toHaveAttribute('data-stage', name, { timeout: 30_000 });

/** The slots that have a syllable, as the page shows them. */
export const slotsOf = async (page: Page) =>
  ((await grid(page).getAttribute('data-slots')) ?? '').split(' ').filter(Boolean).map(Number);

/** The slot that sounds now, as the grid shows it. */
export const slotNow = (page: Page) =>
  page
    .locator('.flow-slot.now')
    .evaluateAll((all) => all.map((el) => Number((el as HTMLElement).dataset.slot)));

/** Slots as seconds from the first drum. */
export const inTime = (slots: readonly number[], bpm: number) =>
  slots.map((slot) => (slot * 15) / bpm);
export const near = (all: readonly number[], wanted: readonly number[]) => {
  expect(all).toHaveLength(wanted.length);
  expect(Math.max(...all.map((t, i) => Math.abs(t - wanted[i]!)))).toBeLessThan(0.0005);
};

export const tapPage = (page: Page) => page.getByTestId('flow-tap');
export const onsetsOf = async (page: Page) =>
  (await tapPage(page).getAttribute('data-onsets'))!.split(' ').map(Number);

/** Nobody taps like a clock: a little too early or too late, the same way each time the test is run. */
export function uneven(seed: number, spread: number): () => number {
  const roll = dice(seed);
  return () => (roll() + roll() - 1) * spread;
}

/** How fast the hands go, in beats a minute. */
export const BPM = 120;
const BEAT = 60_000 / BPM;
const SLOT = BEAT / 4;

/** Taps on the beat with the F key, from one beat on. */
export const beats = (from: number, count: number, off = uneven(3, 14)): TimedAction[] =>
  Array.from({ length: count }, (_, k) => ({
    at: (from + k) * BEAT + off(),
    kind: 'press',
    press: 'f',
  }));

/** Taps on syllables with J and K in turn, each on its slot counted from the first beat, and later than that as a hand is. */
export const syllables = (
  slots: readonly number[],
  late = 20,
  off = uneven(5, 24),
): TimedAction[] =>
  slots.map((slot, i) => ({
    at: slot * SLOT + late + off(),
    kind: 'press',
    press: i % 2 ? 'k' : 'j',
  }));

/** Sets the moment that the taps are counted from, on a page that starts nothing itself: a little after now. */
export const beginIn = (page: Page, ms: number) =>
  take(page).evaluate(
    (root, wait) => root.setAttribute('data-start', String(performance.now() + wait)),
    ms,
  );

/** Four bars with a face of their own. The third leaves out its first beat. */
export const VERSE: readonly number[] = [
  ...[0, 2, 3, 5, 6, 8, 9, 10, 12, 14],
  ...[16, 18, 19, 21, 22, 24, 26, 28, 30],
  ...[33, 34, 36, 38, 40, 41, 42, 44, 46],
  ...[48, 50, 51, 53, 54, 56, 57, 58, 60, 62],
];

/** The slots of a whole song: sixteen bars with syllables, then eight without any, and so on to the end. */
export const songSlots = (bars: number): number[] =>
  Array.from({ length: bars }, (_, bar) => bar)
    .filter((bar) => bar % 24 < 16)
    .flatMap((bar) =>
      VERSE.filter((slot) => Math.floor(slot / 16) === bar % 4).map(
        (slot) => bar * 16 + (slot % 16),
      ),
    );

/** A song that has been taken down: six minutes and a half where nothing else is said. */
export const song = (more: Partial<Flow> = {}): Flow => {
  const { bars = 196 } = more;
  return {
    ...{ title: 'Song', artist: '', words: '', made: 1, by: 'record', bpm: BPM, cut: 4, bars },
    syllables: songSlots(bars).map((slot) => ({ slot })),
    ...more,
  };
};
