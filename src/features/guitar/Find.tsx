// Find it: a note on the staff, and the learner plays it on the guitar or taps
// the place where it lies. Tapping works without a guitar, on a phone as well.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { feedbackSound } from '../../audio/engine';
import { micState, startMic } from '../../audio/mic';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { firstPosition, midiAt, type Place } from '../../engine/guitar/strings';
import { midiToSpelled, noteName } from '../../engine/music/notes';
import { pitchToAbc } from '../../engine/score/abc';
import { gradeAnswer } from '../../engine/session/grade';
import { notes } from '../../input/hub';
import { Notation } from '../../ui/Notation';
import { SignButton } from '../../ui/Sign';
import { Fretboard, ordinal, soundString } from './parts';

const placeWords = ({ string, fret }: Place) =>
  fret === 0
    ? `the open ${ordinal(string)} string`
    : `the ${ordinal(string)} string at fret ${fret}`;

export function FindOnGuitar({ def, fresh, onDone }: DrillProps) {
  const midi = def.params.midi as number;
  const name = noteName(midi, { octave: false });
  const home = firstPosition(midi);
  const [phase, setPhase] = useState<'teach' | 'ask' | 'done'>(fresh ? 'teach' : 'ask');
  const [picked, setPicked] = useState<Place | null>(null);
  const started = useRef(performance.now());
  const result = useRef<DrillResult | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const answer = (got: number, source: string, place: Place | null) => {
    if (phaseRef.current !== 'ask') return;
    const right = got === midi;
    const ms = performance.now() - started.current;
    result.current = {
      correct: right,
      grade: gradeAnswer(right, ms, learner().medianMs('guitar-find')),
      ms,
      expected: noteName(midi),
      got: noteName(got),
      source,
    };
    setPicked(place);
    setPhase('done');
    feedbackSound(right);
  };

  // Attached in the same step that draws the drill, so that a note played straight away is not lost.
  useLayoutEffect(
    () =>
      notes.subscribe((event) => {
        if (event.source !== 'mic') return;
        const right = event.midi === midi;
        // A right note counts at once, a wrong one only when it has been held.
        if (right ? event.confirm : !event.confirm) return;
        // A low string is sometimes heard by its second wave, an octave up: that is no wrong note.
        if (!right && Math.abs(event.midi - midi) === 12) return;
        answer(event.midi, 'mic', firstPosition(event.midi));
      }),
    [],
  );

  // Written an octave above what sounds, as all guitar music is.
  const abc = `X:1\nL:1/4\nM:none\nK:C clef=treble\n${pitchToAbc(midiToSpelled(midi + 12))}4\n`;
  const isRight = result.current?.correct ?? false;

  return (
    <div class="drill" data-testid="drill-guitar-find" data-midi={midi}>
      <Notation single abc={abc} label="A note as guitar music writes it" />
      {phase === 'teach' && home ? (
        <>
          <p class="prompt" data-testid="teach">
            New: this is <strong>{name}</strong>. It lies on {placeWords(home)}.
          </p>
          <Fretboard marked={[home]} labels />
          <p class="small left" data-testid="find-octave">
            Guitar music is written an octave higher than it sounds, so that it fits on one staff.
            What is written here sounds as {noteName(midi)}.
          </p>
          <div class="row">
            <SignButton
              onClick={() => soundString(midi)}
              sign="play"
              says="Hear it"
              data-testid="hear-note"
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
      ) : (
        <>
          <p class="prompt">
            {micState.value === 'on'
              ? 'Play this note on your guitar, or tap where it lies.'
              : 'Tap where this note lies.'}
          </p>
          <Fretboard
            marked={phase === 'done' && home ? [home] : []}
            missed={phase === 'done' && !isRight ? picked : null}
            labels
            {...(phase === 'ask'
              ? { onPick: (place: Place) => answer(midiAt(place), 'screen', place) }
              : {})}
          />
          {phase === 'ask' && micState.value !== 'on' && (
            <p class="small muted">
              With the microphone on you can play it on the guitar instead.{' '}
              <button
                type="button"
                class="quiet small"
                onClick={() => void startMic()}
                data-testid="find-mic"
              >
                Switch it on
              </button>
            </p>
          )}
        </>
      )}
      {phase === 'done' && result.current && (
        <Outcome result={result.current} onNext={() => onDone(result.current!)}>
          {isRight ? (
            <>
              Yes: {name}
              {home ? `, on ${placeWords(home)}` : ''}.
            </>
          ) : (
            <>
              The note is <strong>{name}</strong>
              {home ? `, on ${placeWords(home)}: the place with the dot` : ''}. You{' '}
              {result.current.source === 'mic' ? 'played' : 'tapped'} {result.current.got}.
            </>
          )}
        </Outcome>
      )}
    </div>
  );
}
