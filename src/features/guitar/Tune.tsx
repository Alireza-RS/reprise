// The tuner: pluck a string, see how far it is from its note, turn its peg
// until the needle stands in the middle.

import { useEffect, useRef, useState } from 'preact/hooks';
import { feedbackSound } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { IN_TUNE_CENTS } from '../../engine/guitar/hear';
import { openOf, STRING_LETTERS, STRINGS } from '../../engine/guitar/strings';
import { useTuner } from './listen';
import { GuitarGate, IF_YOU_PLAYED, ordinal, soundString, TunerDial, Uncounted } from './parts';

/**
 * From here on a reading may belong to the string beside the one that is named: the app takes
 * the string whose note is nearest, and the strings are four or five semitones apart.
 */
const MAYBE_ANOTHER_CENTS = 150;

/** What to do about a reading, in words. */
function advice(cents: number): string {
  const off = Math.round(Math.abs(cents));
  if (off <= IN_TUNE_CENTS) return 'In tune. Let it ring a moment.';
  const far =
    off >= 100 ? `${(off / 100).toFixed(1)} semitones` : `${off} hundredths of a semitone`;
  return cents < 0
    ? `Too low by ${far}. Tighten the string: turn its peg so that the note rises.`
    : `Too high by ${far}. Loosen the string a little.`;
}

/**
 * The six strings and the needle. Without a string chosen the app takes the one whose note is
 * nearest; a string that is far off is nearer to its neighbour's note, so its name can be tapped.
 */
export function Tuner(props: { onDone?: (done: readonly number[]) => void }) {
  const [only, setOnly] = useState<number | null>(null);
  const { state, done } = useTuner(only);
  const report = useRef(props.onDone);
  report.current = props.onDone;
  useEffect(() => report.current?.(done), [done]);
  const sounding = state?.string ?? null;

  return (
    <div class="tuner" data-testid="tuner" data-string={sounding ?? ''} data-done={done.join(' ')}>
      <div class="tuner-strings" role="group" aria-label="The six strings, from the lowest">
        {STRINGS.map((string, i) => (
          <button
            type="button"
            class={`tuner-string${string === sounding ? ' sounding' : ''}${string === only ? ' on' : ''}${done.includes(string) ? ' done' : ''}`}
            aria-pressed={string === only}
            title={`Hear the ${ordinal(string)} string as it should sound, and tune that one`}
            onClick={() => {
              setOnly(string === only ? null : string);
              if (string !== only) soundString(openOf(string), 2.4);
            }}
            data-testid={`tuner-string-${string}`}
          >
            <span class="tuner-number">{string}</span>
            <strong>{STRING_LETTERS[i]}</strong>
            <span class="tuner-tick" aria-hidden="true">
              {done.includes(string) ? '✓' : ''}
            </span>
          </button>
        ))}
      </div>
      <TunerDial cents={state?.cents ?? null} isInTune={state?.isInTune ?? false} />
      <p class="tuner-says" data-testid="tuner-says" aria-live="polite">
        {state ? (
          <>
            <strong>
              {capitalOrdinal(state.string)} string, {STRING_LETTERS[6 - state.string]}.
            </strong>{' '}
            {advice(state.cents)}
            {only === null && Math.abs(state.cents) >= MAYBE_ANOTHER_CENTS && (
              <span data-testid="tuner-which">
                {' '}
                This far off it may be the string beside it. Tap the name of the string you plucked,
                and the needle keeps to it.
              </span>
            )}
          </>
        ) : (
          'Pluck one string and let it ring.'
        )}
      </p>
      <p class="small muted">
        {only === null
          ? 'The app takes the string whose note is nearest. If yours is far off, tap its name: you hear how it should sound, and the needle keeps to that string.'
          : `The needle keeps to the ${ordinal(only)} string. Tap its name again to let the app choose.`}
      </p>
    </div>
  );
}

const capitalOrdinal = (string: number) => {
  const word = ordinal(string);
  return word.charAt(0).toUpperCase() + word.slice(1);
};

/** Tune all six strings: each has to stay within five hundredths of a semitone for half a second. */
export function TuneDrill({ fresh, onDone }: DrillProps) {
  const started = useRef(performance.now());
  const tuned = useRef<readonly number[]>([]);
  const [result, setResult] = useState<DrillResult | null>(null);

  const finish = (done: readonly number[]) => {
    if (result) return;
    const isAll = done.length === STRINGS.length;
    const made: DrillResult = {
      correct: isAll,
      grade: isAll ? 3 : 1,
      ms: performance.now() - started.current,
      source: 'mic',
      wrong: STRINGS.length - done.length,
      total: STRINGS.length,
      // Nothing was tuned at all: the guitar was not at hand, and that is no failed try.
      ...(done.length === 0 ? { unmarked: true } : {}),
    };
    setResult(made);
    if (done.length > 0) feedbackSound(isAll);
  };

  return (
    <div class="drill" data-testid="drill-guitar-tune">
      <p class="prompt">{fresh ? 'New: ' : ''}Tune all six strings.</p>
      {fresh && !result && (
        <p class="small left">
          A string that is pulled tighter swings faster, and faster is higher. Pluck a string, watch
          the needle, and turn the peg of that string until the needle stands in the middle. Begin
          below the note and come up to it: a string that is tightened into tune holds better than
          one that is let down into it.
        </p>
      )}
      {!result && (
        <GuitarGate>
          <Tuner
            onDone={(done) => {
              tuned.current = done;
              if (done.length === STRINGS.length) finish(done);
            }}
          />
          <button
            type="button"
            class="quiet"
            onClick={() => finish(tuned.current)}
            data-testid="tune-stop"
          >
            Stop here
          </button>
        </GuitarGate>
      )}
      {result?.unmarked && (
        <Uncounted onNext={() => onDone(result)}>
          No string was tuned, so nothing is counted. {IF_YOU_PLAYED}
        </Uncounted>
      )}
      {result && !result.unmarked && (
        <Outcome result={result} auto={false} onNext={() => onDone(result)}>
          {result.correct ? (
            <>All six strings are in tune.</>
          ) : (
            <>
              {STRINGS.length - (result.wrong ?? 0)} of the six strings were brought into tune. The
              others wait for next time.
            </>
          )}
        </Outcome>
      )}
    </div>
  );
}
