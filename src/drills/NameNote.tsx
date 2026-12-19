import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { feedbackSound, playNote } from '../audio/engine';
import { learner } from '../app/state';
import {
  LETTERS,
  midiToSpelled,
  noteName,
  staffStep,
  type Clef,
  type Letter,
} from '../engine/music/notes';
import { pitchToAbc } from '../engine/score/abcwrite';
import { gradeAnswer } from '../engine/session/grade';
import { Notation } from '../ui/Notation';
import { Outcome, staffPlace } from './common';
import type { DrillProps, DrillResult } from './types';

const ORDER: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** Name it: a note on the staff, and a button for each letter. */
export function NameNote({ def, fresh, onDone }: DrillProps) {
  const clef = def.params.clef as Clef;
  const midi = def.params.midi as number;
  const note = midiToSpelled(midi);
  const [phase, setPhase] = useState<'teach' | 'ask' | 'done'>(fresh ? 'teach' : 'ask');
  const [picked, setPicked] = useState<Letter | null>(null);
  const started = useRef(performance.now());
  const result = useRef<DrillResult | null>(null);
  const place = staffPlace(staffStep(note, clef));
  const sharp = note.alter === 1 ? ' sharp' : note.alter === -1 ? ' flat' : '';

  const answer = (letter: Letter) => {
    if (phase !== 'ask') return;
    const correct = letter === note.letter;
    const ms = performance.now() - started.current;
    result.current = {
      correct,
      grade: gradeAnswer(correct, ms, learner().medianMs('name-note')),
      ms,
      expected: noteName(note),
      got: noteName({ ...note, letter, alter: 0 }),
      source: 'screen',
    };
    setPicked(letter);
    setPhase('done');
    feedbackSound(correct);
    playNote(midi, { when: undefined, dur: 0.5, gain: 0.2 });
  };

  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const letter = event.key.toUpperCase() as Letter;
      if (LETTERS.includes(letter) && event.key.length === 1) answer(letter);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  return (
    <div class="drill" data-testid="drill-name-note">
      <Notation
        single
        abc={`X:1\nL:1/4\nM:none\nK:C clef=${clef}\n${pitchToAbc(note)}4\n`}
        label={`A note ${place} of the ${clef} staff`}
      />
      {phase === 'teach' && (
        <>
          <p class="prompt" data-testid="teach">
            New: this note is{' '}
            <strong>
              {note.letter}
              {sharp}
            </strong>
            . It sits {place} of the {clef} staff.
          </p>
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
      )}
      {phase !== 'teach' && (
        <>
          <p class="prompt">Which note is this?</p>
          <div class="answers">
            {ORDER.map((letter) => (
              <button
                type="button"
                class={`choice${phase === 'done' && letter === note.letter ? ' right' : ''}${phase === 'done' && letter === picked && letter !== note.letter ? ' wrong' : ''}`}
                data-testid={`answer-${letter}`}
                disabled={phase === 'done'}
                onClick={() => answer(letter)}
              >
                {letter}
              </button>
            ))}
          </div>
        </>
      )}
      {phase === 'done' && result.current && (
        <Outcome right={result.current.correct} onNext={() => onDone(result.current!)}>
          {result.current.correct ? (
            <>
              Yes: {note.letter}
              {sharp}.
            </>
          ) : (
            <>
              This is{' '}
              <strong>
                {note.letter}
                {sharp}
              </strong>
              , {place}. You answered {picked}.
            </>
          )}
        </Outcome>
      )}
    </div>
  );
}
