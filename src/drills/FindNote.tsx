import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { feedbackSound } from '../audio/engine';
import { learner, prefs } from '../app/state';
import { midiToSpelled, noteName, type Clef } from '../engine/music/notes';
import { pitchToAbc } from '../engine/score/abcwrite';
import { gradeAnswer } from '../engine/session/grade';
import { notes } from '../input/hub';
import { Keyboard } from '../ui/Keyboard';
import { Notation } from '../ui/Notation';
import { Outcome } from './common';
import type { DrillProps, DrillResult } from './types';

/** The octave of on-screen keys around a note: from the C below it to the C above. */
export function keysAround(midi: number): { low: number; high: number } {
  const low = Math.floor(midi / 12) * 12;
  return { low, high: low + 12 };
}

/** Find it: a note on the staff, and the learner plays the key. */
export function FindNote({ def, fresh, onDone }: DrillProps) {
  const clef = def.params.clef as Clef;
  const midi = def.params.midi as number;
  const note = midiToSpelled(midi);
  const range = keysAround(midi);
  const [phase, setPhase] = useState<'teach' | 'ask' | 'done'>(fresh ? 'teach' : 'ask');
  const [played, setPlayed] = useState<number | null>(null);
  const started = useRef(performance.now());
  const result = useRef<DrillResult | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Attached in the same step that draws the drill, so a key pressed straight away is not lost.
  useLayoutEffect(
    () =>
      notes.subscribe((event) => {
        if (phaseRef.current !== 'ask') return;
        const right = event.midi === midi;
        // Through the microphone a right note counts at once, a wrong one only when it has been held.
        if (event.source === 'mic' && (right ? event.confirm : !event.confirm)) return;
        const ms = performance.now() - started.current;
        result.current = {
          correct: right,
          grade: gradeAnswer(right, ms, learner().medianMs('find-note')),
          ms,
          expected: noteName(midi),
          got: noteName(event.midi),
          source: event.source,
          ...(event.cents !== undefined ? { cents: Math.round(event.cents) } : {}),
        };
        setPlayed(event.midi);
        setPhase('done');
        feedbackSound(right);
      }),
    [],
  );

  return (
    <div class="drill" data-testid="drill-find-note">
      <Notation
        single
        abc={`X:1\nL:1/4\nM:none\nK:C clef=${clef}\n${pitchToAbc(note)}4\n`}
        label={`A note on the ${clef} staff`}
      />
      {phase === 'teach' ? (
        <>
          <p class="prompt" data-testid="teach">
            New: this is <strong>{noteName(midi)}</strong>, and here is its key.
          </p>
          <Keyboard
            low={range.low}
            high={range.high}
            marked={[midi]}
            labels
            hints={prefs.value.keyHints}
            computerKeys={false}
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
        </>
      ) : (
        <>
          <p class="prompt">Play this note.</p>
          <Keyboard
            low={range.low}
            high={range.high}
            marked={phase === 'done' ? [midi] : []}
            missed={phase === 'done' && played !== midi ? played : null}
            hints={prefs.value.keyHints}
            computerKeys={phase === 'ask'}
          />
        </>
      )}
      {phase === 'done' && result.current && (
        <Outcome right={result.current.correct} onNext={() => onDone(result.current!)}>
          {result.current.correct ? (
            <>Yes: {noteName(midi)}.</>
          ) : (
            <>
              The note is <strong>{noteName(midi)}</strong>, the key with the dot. You played{' '}
              {noteName(played ?? 0)}, the key with the cross.
            </>
          )}
        </Outcome>
      )}
    </div>
  );
}
