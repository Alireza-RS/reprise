// How sure the app is after each answer, with a hundred people in the place of a percentage.

import { useState } from 'preact/hooks';
import {
  BKT_DEFAULT,
  BKT_PRIOR,
  bktUpdate,
  GAP_THRESHOLD,
  KNOWN_THRESHOLD,
} from '../../engine/skills/bkt';
import { Choice, FIGURE_WIDTH, Figure, line, Readout } from './kit';

/** A note that has been known for weeks. */
const WELL_KNOWN = 0.95;
/** So many of the last answers fit into the curve. */
const SHOWN = 9;

export interface Crowd {
  /** How many of a hundred know it, and how many do not. */
  know: number;
  not: number;
  /** How many of each would have given the answer that was given. */
  knowLeft: number;
  notLeft: number;
}

/** A hundred people of whom the app is equally sure, and who of them would have answered like this. */
export function crowdOf(belief: number, isRight: boolean | null): Crowd {
  const know = Math.round(belief * 100);
  const not = 100 - know;
  const { slip, guess } = BKT_DEFAULT;
  if (isRight === null) return { know, not, knowLeft: know, notLeft: not };
  return {
    know,
    not,
    knowLeft: Math.round(know * (isRight ? 1 - slip : slip)),
    notLeft: Math.round(not * (isRight ? guess : 1 - guess)),
  };
}

/** The belief before the first answer and after each one. */
export const beliefsAfter = (start: number, answers: readonly boolean[]): number[] =>
  answers.reduce((out, isRight) => [...out, bktUpdate(out.at(-1)!, isRight)], [start]);

const percent = (p: number) => Math.round(p * 100);

function verdict(answers: readonly boolean[], belief: number): string {
  if (answers.length === 0) return '';
  const misses = answers.length - 1 - answers.lastIndexOf(true);
  if (misses >= 2 && belief < GAP_THRESHOLD) return ' Now it would look underneath.';
  if (misses > 0 && belief >= GAP_THRESHOLD) return ' Probably a slip.';
  return belief >= KNOWN_THRESHOLD ? ' That counts as known.' : '';
}

/** Ten rows of ten. Whoever would have answered otherwise is only an outline of a dot. */
function People({ know, knowLeft, notLeft }: Crowd) {
  return (
    <>
      {Array.from({ length: 100 }, (_, i) => {
        const [x, y] = [9 + Math.floor(i / 10) * 14, 9 + (i % 10) * 14];
        const isKnower = i < know;
        const isLeft = isKnower ? i < knowLeft : i - know < notLeft;
        return (
          <g class={isLeft ? '' : 'f-gone'}>
            {isKnower ? (
              <circle class="f-dot" cx={x} cy={y} r="4.6" />
            ) : (
              <path class="f-cross" d={`M${x - 3.6} ${y - 3.6}l7.2 7.2m0 -7.2l-7.2 7.2`} />
            )}
          </g>
        );
      })}
    </>
  );
}

export function Belief() {
  const [start, setStart] = useState(WELL_KNOWN);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const beliefs = beliefsAfter(start, answers);
  const now = beliefs.at(-1)!;
  const last = answers.at(-1) ?? null;
  const crowd = crowdOf(beliefs.at(-2) ?? start, last);

  const [left, right] = [188, FIGURE_WIDTH - 8];
  const y = (p: number) => 134 - p * 124;
  const shown = beliefs.slice(-SHOWN);
  const x = (i: number) => left + (i * (right - left)) / (SHOWN - 1);
  const first = answers.length - shown.length + 1;
  return (
    <>
      <Choice
        label="How well the note is known before"
        options={[
          { value: WELL_KNOWN, label: 'A note known for weeks' },
          { value: BKT_PRIOR, label: 'A new note' },
        ]}
        value={start}
        onPick={(value) => {
          setStart(value);
          setAnswers([]);
        }}
      />
      <Figure
        height={146}
        label={`A hundred people: ${crowd.know} know it and ${crowd.not} do not. After ${answers.length} answers the app is ${percent(now)} percent sure.`}
      >
        <People {...crowd} />
        {[0, KNOWN_THRESHOLD, 1].map((p) => (
          <>
            <line class="f-line" x1={left} y1={y(p)} x2={right} y2={y(p)} />
            <text class="f-text" x={left - 6} y={y(p) + 4} text-anchor="end">
              {percent(p)}
            </text>
          </>
        ))}
        <path class="f-curve" d={line(shown.map((p, i): [number, number] => [x(i), y(p)]))} />
        {shown.map((p, i) => {
          const isRight = i === 0 && first === 0 ? null : answers[first + i - 1]!;
          return isRight === false ? (
            <path
              class="f-cross strong"
              d={`M${x(i) - 4.5} ${y(p) - 4.5}l9 9m0 -9l-9 9`}
              data-belief={percent(p)}
            />
          ) : (
            <circle
              class={`f-dot${isRight === null ? ' now' : ''}`}
              cx={x(i)}
              cy={y(p)}
              r="4.6"
              data-belief={percent(p)}
            />
          );
        })}
      </Figure>
      <Readout>
        {last === null
          ? `${crowd.know} dots know it, ${crowd.not} crosses do not. So the app is ${percent(now)} percent sure.`
          : `${last ? 'Right' : 'Wrong'}, as it would be for about ${crowd.knowLeft} of the ${crowd.know} who know it, and for about ${crowd.notLeft} of the ${crowd.not} who do not. Now the app is ${percent(now)} percent sure.${verdict(answers, now)}`}
      </Readout>
      <div class="row">
        <button type="button" onClick={() => setAnswers([...answers, false])}>
          It goes wrong
        </button>
        <button type="button" onClick={() => setAnswers([...answers, true])}>
          It goes right
        </button>
        <button
          type="button"
          class="quiet"
          disabled={answers.length === 0}
          onClick={() => setAnswers([])}
        >
          Start again
        </button>
      </div>
    </>
  );
}
