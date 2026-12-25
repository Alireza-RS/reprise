// What there is to see in a flow, in sentences. Each says something that can
// be checked in the grid, and what it does to the ear.

import { listed, plural } from '../../app/format';
import { shapeOf, slotsIn, type Bars, type Shape } from '../../engine/flow/flow';
import { slotName } from '../../engine/flow/written';

/** No more sentences than this about bars that are alike, and no more numbers in one of them. */
const MOST_ALIKE = 3;
const MOST_NAMED = 6;
/** So many bars without a syllable are a break, and no more breaks than this are named one by one. */
const BREAK = 4;
const MOST_BREAKS = 4;
/** Where a flow is busy and where it is calm is said of so many bars at a time, and only if they differ this much. */
const STRETCH = 4;
const DIFFERS = 1.25;

const barsWord = (numbers: readonly number[]) =>
  `${numbers.length === 1 ? 'Bar' : 'Bars'} ${listed(numbers.map(String))}`;

export function factsOf(flow: Bars): string[] {
  const { syllables, bars, cut } = flow;
  const n = syllables.length;
  if (n < 2) return [];
  const shape = shapeOf(flow);
  const out: string[] = [];

  out.push(
    `${plural(n, 'syllable')} in ${plural(bars, 'bar')}, about ${shape.aSecond.toFixed(1)} a second.`,
  );

  // Where they would fall if it were all the same where they fall.
  const share = shape.onBeat / n;
  const usual = 1 / cut;
  const landing =
    share >= 1.5 * usual
      ? 'So it leans on the beat, and sounds steady and square.'
      : share <= 0.67 * usual
        ? 'So it goes around the beat, and pulls against the drums.'
        : 'So it neither leans on the beat nor keeps away from it.';
  out.push(
    `${shape.onBeat} of them ${shape.onBeat === 1 ? 'falls' : 'fall'} on a beat. Thrown in at random it would be about ${Math.round(n * usual)}. ${landing}`,
  );

  out.push(...overall(shape, flow));

  if (bars > 1) {
    if (shape.silent.length > 0 && shape.silent.length < 4)
      out.push(
        `Nothing ever falls on beat ${listed(shape.silent.map((beat) => String(beat + 1)))}: the drums have it to themselves.`,
      );
    out.push(...alike(shape.form, shape.isVaried));
  }

  for (const { rhyme, times, slot, there } of shape.rhymes) {
    if (times < 2) continue;
    const where = `“${slotName(slot, cut)}”`;
    out.push(
      there === times
        ? `Rhyme ${rhyme} lands on ${where} ${times === 2 ? 'both times' : `all ${times} times`}. The ear learns to wait for it.`
        : there > 1
          ? `Rhyme ${rhyme} lands on ${where} ${there} times out of ${times}. The others come where nobody waits for them.`
          : `Rhyme ${rhyme} comes ${times} times, and never twice on the same slot.`,
    );
  }

  const ends = lastStressed(flow);
  if (ends) out.push(ends);
  return out;
}

/** What only shows in many bars: where nobody raps, and where it is busy or calm. */
function overall({ perBar }: Shape, { bars, cut, bpm }: Bars): string[] {
  const out: string[] = [];
  const breaks: { from: number; to: number }[] = [];
  for (const [bar, count] of perBar.entries()) {
    if (count > 0) continue;
    if (breaks.at(-1)?.to === bar) breaks.at(-1)!.to += 1;
    else breaks.push({ from: bar, to: bar + 1 });
  }
  const long = breaks.filter(({ from, to }) => to - from >= BREAK);
  const range = ({ from, to }: { from: number; to: number }) => `${from + 1} to ${to}`;
  if (long.length > 0) {
    const longest = long.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    out.push(
      long.length <= MOST_BREAKS
        ? `Nobody raps in bars ${listed(long.map(range))}.`
        : `There are ${long.length} breaks of ${BREAK} bars or more. The longest is in bars ${range(longest)}.`,
    );
  }

  const seconds = (STRETCH * slotsIn(cut) * 60) / (bpm * cut);
  const stretches = Array.from({ length: Math.floor(bars / STRETCH) }, (_, i) => {
    const from = i * STRETCH;
    const its = perBar.slice(from, from + STRETCH);
    return {
      name: range({ from, to: from + STRETCH }),
      aSecond: its.reduce((a, b) => a + b, 0) / seconds,
      isFull: its.every((count) => count > 0),
    };
  }).filter(({ isFull }) => isFull);
  if (stretches.length < 3) return out;
  const most = stretches.reduce((a, b) => (b.aSecond > a.aSecond ? b : a));
  const least = stretches.reduce((a, b) => (b.aSecond < a.aSecond ? b : a));
  if (most.aSecond >= DIFFERS * least.aSecond)
    out.push(
      `It is busiest in bars ${most.name}, with ${most.aSecond.toFixed(1)} syllables a second, and calmest in bars ${least.name}, with ${least.aSecond.toFixed(1)}.`,
    );
  return out;
}

/** Which bars have the same rhythm, the most frequent one first. */
function alike(form: readonly (number | null)[], isVaried: readonly boolean[]): string[] {
  const its = new Map<number, number[]>();
  for (const [bar, first] of form.entries())
    if (first !== null) its.set(first, [...(its.get(first) ?? []), bar]);
  const often = [...its.values()].sort((a, b) => b.length - a.length);
  const said = often.flatMap((its) => {
    if (its.length < 2) return [];
    const same = its.filter((i) => !isVaried[i]).map((i) => i + 1);
    const varied = its.filter((i) => isVaried[i]).map((i) => i + 1);
    if (its.length > MOST_NAMED)
      return [
        `The rhythm of bar ${same[0]} comes ${its.length} times${varied.length > 0 ? `, ${varied.length} of them with a small change` : ''}.`,
      ];
    const again =
      same.length > 1 ? `${barsWord(same)} have the same rhythm` : `Bar ${same[0]} comes back`;
    if (varied.length === 0) return [`${again}.`];
    const changed = `with a small change in ${varied.length === 1 ? 'bar' : 'bars'} ${listed(varied.map(String))}`;
    return [`${again}${same.length > 1 ? `, and it comes back ${changed}` : ` ${changed}`}.`];
  });
  if (said.length === 0) return ['No two bars have the same rhythm.'];
  return said.slice(0, MOST_ALIKE);
}

/** Where the bars end: on the same slot, that closes the lines. */
function lastStressed({ syllables, bars, cut }: Bars): string | null {
  const wide = slotsIn(cut);
  if (bars < 3) return null;
  const ends = Array.from({ length: bars }, (_, bar) =>
    syllables.findLast(({ slot }) => Math.floor(slot / wide) === bar),
  ).flatMap((one) => (one ? [one.slot % wide] : []));
  if (ends.length < 3 || ends.some((slot) => slot !== ends[0])) return null;
  return `Every bar ends on “${slotName(ends[0]!, cut)}”. That closes the lines like a door.`;
}
