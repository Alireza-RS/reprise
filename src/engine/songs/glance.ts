// A song at a glance: its sections one after the other, the melody in each as
// a picture, and how much of it has been learned.

import { chooseLeafBars, type ChunkPlan } from '../score/chunks';
import { formOf, lettersOf, type Named } from '../score/form';
import type { Score } from '../score/score';
import type { SongPath, SongStep } from '../skills/catalog';
import type { Learner } from '../skills/learner';

/** One note as a line in the picture: where it begins and how long it is, in bars from the first of its section. */
export interface Line {
  x: number;
  long: number;
  midi: number;
  bar: number;
}

export interface Section extends Named {
  fromBar: number;
  toBar: number;
  /** How long it is, in whole bars of the song. */
  long: number;
  lines: Line[];
  /** The place in the list of the first section with exactly the same notes, or null. */
  sameAs: number | null;
}

/** A place in the picture: in which section, and how far into it, in bars. */
export interface Place {
  section: number;
  x: number;
}

/** Where a bar of the song lies in the picture, when a share of it is over. */
export function placeIn(
  score: Pick<Score, 'bars'>,
  sections: readonly Section[],
  bar: number,
  share: number,
): Place | null {
  const section = sections.findIndex(({ fromBar, toBar }) => fromBar <= bar && bar <= toBar);
  const its = sections[section];
  if (!its) return null;
  let [before, all] = [0, 0];
  for (const { number, lengthTicks } of score.bars) {
    if (number < its.fromBar || number > its.toBar) continue;
    if (number < bar) before += lengthTicks;
    if (number === bar) before += share * lengthTicks;
    all += lengthTicks;
  }
  return { section, x: (its.long * before) / all };
}

/** Every section of a song. Those of a long one are what is learned of it; a short one has them only to be seen. */
export function sectionsOf(score: Score, plan: ChunkPlan): Section[] {
  const byId = new Map(plan.chunks.map((chunk) => [chunk.id, chunk]));
  const starts =
    plan.tops.length > 1
      ? plan.tops.map((id, i) => (i === 0 ? plan.tuneFrom : byId.get(id)!.fromBar))
      : formOf(score, chooseLeafBars(score)).sections;
  const names = lettersOf(score, starts);
  const full = score.bars.find((bar) => bar.number > 0)?.nominalTicks ?? score.beatTicks;
  const signs: string[] = [];
  return starts.map((start, i) => {
    // What leads in to the first of them belongs to its picture, but not to what it is compared by.
    const fromBar = i === 0 ? score.bars[0]!.number : start;
    const toBar = (starts[i + 1] ?? score.bars.at(-1)!.number + 1) - 1;
    const bars = score.bars.filter(({ number }) => number >= fromBar && number <= toBar);
    const notes = score.melody.filter(({ bar }) => bar >= fromBar && bar <= toBar);
    const begin = bars.find(({ number }) => number >= start)!.startTick;
    const sign = notes
      .filter(({ startTick }) => startTick >= begin)
      .map(({ startTick, durTicks, midi }) => `${startTick - begin}:${durTicks}:${midi}`)
      .join(' ');
    const same = sign === '' ? -1 : signs.indexOf(sign);
    signs.push(sign);
    return {
      ...names[i]!,
      fromBar,
      toBar,
      long: bars.reduce((sum, { lengthTicks }) => sum + lengthTicks, 0) / full,
      lines: notes.map(({ startTick, durTicks, midi, bar }) => ({
        x: (startTick - bars[0]!.startTick) / full,
        long: durTicks / full,
        midi,
        bar,
      })),
      sameAs: same < 0 ? null : same,
    };
  });
}

/** The bars that can be played note by note, those that come back counted wherever they are. */
export function barsKnown(learner: Learner, path: SongPath, plan: ChunkPlan): Set<number> {
  const known = new Set(
    path.steps.filter(({ notes }) => learner.known(notes)).map(({ chunk }) => chunk.id),
  );
  const bars = new Set<number>();
  for (const { id, duplicateOf, fromBar, toBar } of plan.chunks)
    if (known.has(duplicateOf ?? id)) for (let bar = fromBar; bar <= toBar; bar += 1) bars.add(bar);
  return bars;
}

/**
 * The steps that a section is learned in, and the way into the next one. Of what comes back they
 * are the steps of the place where it was first.
 */
export function stepsOf(
  path: SongPath,
  plan: ChunkPlan,
  { fromBar, toBar }: Pick<Section, 'fromBar' | 'toBar'>,
): SongStep[] {
  const its = new Set(
    plan.chunks
      .filter((c) => c.fromBar >= fromBar && (c.isSeam ? c.fromBar : c.toBar) <= toBar)
      .map((c) => c.duplicateOf ?? c.id),
  );
  return path.steps.filter(({ chunk }) => its.has(chunk.id));
}
