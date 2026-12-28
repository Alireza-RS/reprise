// Play a chord from memory: one strum, and the app says whether it was the
// chord, which other chord it was, or which of its notes did not come.

import { useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { feedbackSound } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { CHORD_SHAPES, stringsGiving } from '../../engine/guitar/chords';
import { wasChord, type ChordVerdict } from '../../engine/guitar/hear';
import { gradeAnswer } from '../../engine/session/grade';
import { GUITAR_CHORDS } from '../../engine/skills/catalog';
import { SignButton } from '../../ui/Sign';
import { useStrums } from './listen';
import {
  ChordBox,
  GuitarGate,
  IF_YOU_PLAYED,
  shapeLines,
  soundChord,
  Uncounted,
  verdictLines,
} from './parts';

const AMONG: readonly string[] = GUITAR_CHORDS;

export function ChordDrill({ def, fresh, onDone }: DrillProps) {
  const name = def.params.chord as string;
  const shape = CHORD_SHAPES[name];
  const [phase, setPhase] = useState<'teach' | 'ask' | 'done'>(fresh ? 'teach' : 'ask');
  /** Looked at the shape while being asked: then it was not from memory. */
  const [hasPeeked, setHasPeeked] = useState(false);
  /** What the last strum was, where it was not the chord clearly. */
  const [found, setFound] = useState<ChordVerdict | null>(null);
  const [tries, setTries] = useState(0);
  const [result, setResult] = useState<DrillResult | null>(null);
  const started = useRef(performance.now());

  const finish = (right: boolean, last: ChordVerdict | null) => {
    const ms = performance.now() - started.current;
    const made: DrillResult = {
      correct: right,
      grade: !right ? 1 : hasPeeked ? 2 : gradeAnswer(true, ms, learner().medianMs('guitar-chord')),
      ms,
      source: 'mic',
      expected: name,
      ...(last?.heardAs ? { got: last.heardAs } : {}),
      // Nothing was strummed: the guitar was not at hand, and that is no failed try.
      ...(!right && tries === 0 && (!last || last.verdict === 'none') ? { unmarked: true } : {}),
    };
    setFound(last);
    setResult(made);
    setPhase('done');
    if (!made.unmarked) feedbackSound(right);
  };

  useStrums(
    {
      onStrum: ({ notes, whole }) => {
        if (!notes) return;
        let heard = wasChord(notes, name, AMONG);
        // A string that was put right and plucked alone makes the chord whole: what rings now counts.
        if (heard.verdict !== 'yes' && whole && wasChord(whole, name, AMONG).verdict === 'yes')
          heard = wasChord(whole, name, AMONG);
        if (heard.verdict === 'yes') return finish(true, heard);
        if (heard.verdict === 'other') return finish(false, heard);
        setFound(heard);
        if (heard.verdict === 'unclear') setTries((n) => n + 1);
      },
    },
    phase === 'ask',
  );

  if (!shape) return <p>This chord is not part of this build of the app.</p>;
  const flagged = found
    ? [...new Set(found.unheard.flatMap((note) => stringsGiving(shape, note)))]
    : [];
  const showsShape = phase !== 'ask' || hasPeeked;

  return (
    <div class="drill" data-testid="drill-guitar-chord" data-chord={name} data-phase={phase}>
      <p class="prompt">
        {phase === 'teach' ? (
          <>
            New: the chord <strong>{shape.spoken}</strong>, written {name}.
          </>
        ) : (
          <>
            Play <strong>{shape.spoken}</strong> from memory: one slow strum, and let it ring.
          </>
        )}
      </p>
      {showsShape && (
        <div class="chord-card">
          <ChordBox name={name} flagged={phase === 'teach' ? [] : flagged} />
          <ul class="chord-lines">
            {shapeLines(shape).map((line) => (
              <li>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {phase === 'teach' && (
        <>
          <p class="small left">
            The picture is the neck seen from the front, standing upright: the thickest string is on
            the left, and the thick line on top is the nut, where the neck ends. Press with the
            fingertips, just behind the fret, so that the strings next to them are free to ring.
          </p>
          <div class="row">
            <SignButton
              onClick={() => soundChord(name)}
              sign="play"
              says="Hear it"
              data-testid="hear-chord"
            />
            <button
              type="button"
              class="primary"
              data-testid="try-it"
              onClick={() => {
                started.current = performance.now();
                setPhase('ask');
              }}
            >
              Got it, ask me
            </button>
          </div>
        </>
      )}
      {phase === 'ask' && (
        <GuitarGate>
          <p class="pill steady" data-testid="chord-listening">
            Listening for a strum
          </p>
          {found && (
            <div class="note-box warn left" data-testid="chord-hint" aria-live="polite">
              {verdictLines(name, found).map((line) => (
                <p>{line}</p>
              ))}
              <p class="small">Put it right and strum again.</p>
            </div>
          )}
          <div class="row">
            {!hasPeeked && (
              <button type="button" onClick={() => setHasPeeked(true)} data-testid="peek">
                Show me the shape
              </button>
            )}
            <button
              type="button"
              class="quiet"
              onClick={() => finish(false, found)}
              data-testid="chord-stop"
            >
              Leave it for now
            </button>
          </div>
        </GuitarGate>
      )}
      {phase === 'done' && result?.unmarked && (
        <Uncounted onNext={() => onDone(result)}>
          Nothing was strummed, so nothing is counted. {IF_YOU_PLAYED}
        </Uncounted>
      )}
      {phase === 'done' && result && !result.unmarked && (
        <Outcome result={result} onNext={() => onDone(result)}>
          {result.correct ? (
            <>
              Yes: {shape.spoken}
              {hasPeeked ? ', with a look at the shape' : ''}. Every note of it was heard.
            </>
          ) : (
            <>{found ? verdictLines(name, found).join(' ') : `That was not ${shape.spoken} yet.`}</>
          )}
        </Outcome>
      )}
    </div>
  );
}
