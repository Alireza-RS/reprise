// A demonstration about saying a tune again: five notes, and then the same
// five once more, moved as a whole, with steps of other sizes, or with other
// ups and downs. What is counted of each way stands beside it; whether it is
// still the tune is left to the ears.

import { useState } from 'preact/hooks';
import { audio, playSequence } from '../../audio/engine';
import { noteName } from '../../engine/music/notes';
import { Choice, FIGURE_WIDTH, Figure, Play, Readout, line, useStage } from './kit';

/** Five notes written for the lessons, in piano keys from the first: the phrase of the lesson on moving a tune. */
const PHRASE = [0, 2, 4, 0, 7] as const;
/** The piano key of its first note: the G above middle C. */
const FIRST = 67;
/** The ways of saying it again, in piano keys from that first note. */
export const WAYS = {
  same: { label: 'The same again', keys: [0, 2, 4, 0, 7] },
  moved: { label: 'Moved as a whole', keys: [-5, -3, -1, -5, 2] },
  steps: { label: 'Other steps', keys: [0, 2, 3, 0, 7] },
  turns: { label: 'Other ups and downs', keys: [0, 4, 2, 7, 0] },
} as const;
export type Way = keyof typeof WAYS;

/** Seconds from one note to the next, and how many notes long the breath between the two is. */
const EVERY = 0.38;
const BREATH = 2;

/** The steps of a row of notes: by how many keys each goes on from the one before. */
export const stepsOf = (keys: readonly number[]): number[] =>
  keys.slice(1).map((key, i) => key - keys[i]!);

/** What is the same in a way of saying the phrase again, counted from its notes. */
export function heldAgainst(keys: readonly number[], phrase: readonly number[] = PHRASE) {
  const [mine, its] = [stepsOf(keys), stepsOf(phrase)];
  return {
    /** How many of its steps go the same way, up, down or along, and how many are as large too. */
    sameWay: mine.filter((step, i) => Math.sign(step) === Math.sign(its[i]!)).length,
    sameSize: mine.filter((step, i) => step === its[i]).length,
    of: its.length,
    /** How many of its notes are the very same keys. */
    sameKeys: keys.filter((key, i) => key === phrase[i]).length,
  };
}

const said = (steps: readonly number[]): string =>
  steps
    .map((step) => (step === 0 ? 'along' : `${step > 0 ? 'up' : 'down'} ${Math.abs(step)}`))
    .join(', ');

export function SaidAgain() {
  const [way, setWay] = useState<Way>('same');
  const stage = useStage();
  const again = WAYS[way].keys;
  const all = [...PHRASE, ...again].map((key) => FIRST + key);
  const moments = all.map((_, i) => (i < PHRASE.length ? i : i + BREATH) * EVERY);
  const [low, high] = [FIRST - 7, FIRST + 9];
  const y = (key: number) => 104 - ((key - low) / (high - low)) * 92;
  const x = (i: number) => 24 + (i < PHRASE.length ? i : i + 1) * ((FIGURE_WIDTH - 48) / 10);
  const path = (from: number) =>
    line(
      all.slice(from, from + PHRASE.length).flatMap((key, i): [number, number][] => [
        [x(from + i) - 11, y(key)],
        [x(from + i) + 11, y(key)],
      ]),
    );
  const held = heldAgainst(again);
  return (
    <>
      <Choice
        label="How the five notes are said again"
        options={(Object.keys(WAYS) as Way[]).map((value) => ({ value, label: WAYS[value].label }))}
        value={way}
        onPick={setWay}
      />
      <Figure
        height={112}
        label={`Five notes as steps on a ladder of piano keys, and after a gap the same five said again: ${WAYS[way].label.toLowerCase()}.`}
      >
        <path class="f-curve ghost" d={path(0)} />
        <path class="f-curve" d={path(PHRASE.length)} />
        {all.map((key, i) => (
          <circle class={`f-dot${stage.at === i ? ' now' : ''}`} cx={x(i)} cy={y(key)} r="5" />
        ))}
        <text class="f-text" x={x(0) - 11} y="110">
          First
        </text>
        <text class="f-text" x={x(PHRASE.length) - 11} y="110">
          Again
        </text>
      </Figure>
      <Readout>
        First {said(stepsOf(PHRASE))}. Again {said(stepsOf(again))}, beginning on{' '}
        {noteName(FIRST + again[0]!)}. Of its {held.of} steps, {held.sameWay} go the same way and{' '}
        {held.sameSize} are as large as well. {held.sameKeys} of its {again.length} notes are the
        very same keys.
      </Readout>
      <Play
        onClick={() => {
          const start = audio().currentTime + 0.08;
          playSequence(
            all.map((midi, i) => ({ at: moments[i]!, dur: EVERY * 0.9, midi })),
            { startAt: start, target: stage.open() },
          );
          stage.light(start, moments, moments.at(-1)! + EVERY);
        }}
      >
        Play the five notes, and then again
      </Play>
    </>
  );
}
