// What there is to see in a flow, in sentences. Each says something that can
// be checked in the grid, and what it does to the ear.

import { listed, plural } from '../../app/format';
import { shapeOf, slotsIn, type Bars } from '../../engine/flow/flow';
import { slotName } from '../../engine/flow/written';

/** No more sentences than this about bars that are alike. */
const MOST_ALIKE = 3;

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

/** Which bars have the same rhythm. */
function alike(form: readonly (number | null)[], isVaried: readonly boolean[]): string[] {
  const said = [...new Set(form)].flatMap((first) => {
    if (first === null) return [];
    const its = form.flatMap((one, i) => (one === first ? [i] : []));
    if (its.length < 2) return [];
    const same = its.filter((i) => !isVaried[i]).map((i) => i + 1);
    const varied = its.filter((i) => isVaried[i]).map((i) => i + 1);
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
