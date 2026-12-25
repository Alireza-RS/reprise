// Finding the note that a tune wants to end on. The tune stops one note
// early; keys may be tried for as long as one likes, also as its ending.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import type { DrillProps, DrillResult } from '../../drills/types';
import { HOMES, makeHome, nearest, placeInKey, sungOut } from '../../engine/ear/home';
import { endOfRound, levelFor } from '../../engine/ear/round';
import { noteName } from '../../engine/music/notes';
import { dice } from '../../engine/random';
import { notes } from '../../input/hub';
import { Keyboard } from '../../ui/Keyboard';
import { anySeed, RoundEnd } from './Choose';
import { Beads, HearButton, LevelLine, LevelPick, Told, Waves } from './parts';
import { usePlayer } from './sound';

const LEVELS = [
  'With its chords under it',
  'The tune by itself',
  'By itself, and in minor as well',
] as const;

export function HomeNote({ def, fresh, inParts, onDone }: DrillProps) {
  const player = usePlayer();
  const [roll] = useState(() => dice(anySeed()));
  const [level, setLevel] = useState(() => levelFor(learner().get(def.id), HOMES, !inParts));
  const [question, setQuestion] = useState(() => makeHome(level, roll));
  const [phase, setPhase] = useState<'teach' | 'ask' | 'told' | 'done'>(fresh ? 'teach' : 'ask');
  /** The key tried last. */
  const [tried, setTried] = useState<number | null>(null);
  const [answered, setAnswered] = useState<readonly boolean[]>([]);
  const began = useRef(performance.now());
  const [end, setEnd] = useState<{ result: DrillResult; next: number } | null>(null);
  const goOn = useRef<HTMLButtonElement>(null);
  const isAsking = useRef(phase === 'ask');
  isAsking.current = phase === 'ask';
  const { phrase, withChords } = question;
  const low = Math.floor(phrase.rest / 12) * 12;

  const ask = (of = question) => {
    setTried(null);
    setPhase('ask');
    void player.play(of.piece);
  };
  const ending = (midi: number) =>
    void player.play(sungOut(phrase, withChords, nearest(midi % 12, phrase.rest)));

  const answer = () => {
    if (tried === null) return;
    const isRight = tried % 12 === phrase.home;
    setAnswered([...answered, isRight]);
    setPhase('told');
    ending(phrase.rest);
  };

  const next = () => {
    if (answered.length < HOMES.tunes) {
      const other = makeHome(level, roll);
      setQuestion(other);
      return ask(other);
    }
    player.stop();
    const wrong = answered.filter((one) => !one).length;
    const round = { wrong, of: HOMES.tunes, level };
    const { result, next: after } = endOfRound(round, learner().get(def.id), HOMES, !inParts);
    setEnd({ result: { ...result, ms: performance.now() - began.current }, next: after });
    setPhase('done');
  };

  // Attached before the first paint, so that a key pressed straight away is not lost.
  useLayoutEffect(
    () =>
      notes.subscribe((event) => {
        // The microphone's first word on a note may still be taken back.
        if (!isAsking.current || (event.source === 'mic' && !event.confirm)) return;
        player.stop();
        setTried(event.midi);
      }),
    [],
  );
  useEffect(() => {
    if (phase === 'ask') ask();
  }, []);
  useEffect(() => {
    if (phase === 'told') goOn.current?.focus({ preventScroll: true });
  }, [phase]);

  const isRight = answered.at(-1) === true;
  return (
    <div
      class="drill ear"
      data-testid="drill-ear-tonic"
      data-phase={phase}
      data-level={level}
      data-asked={answered.length}
      data-tried={tried ?? ''}
    >
      {(phase === 'ask' || phase === 'told') && (
        <LevelLine level={level} words={LEVELS} needed={HOMES.needed} />
      )}
      {phase === 'teach' && (
        <>
          <p class="prompt" data-testid="teach">
            New: find the note that a tune wants to end on.
          </p>
          <p class="left">
            You hear a short tune that stops one note early. It leaves a feeling of “and then?”. One
            note answers it and brings the tune home. Hum it first, if you like. Then look for it on
            the keys.
          </p>
          <div class="row">
            <button
              type="button"
              onClick={() => void player.play(question.piece)}
              data-testid="sample-open"
            >
              Hear a tune that stops early
            </button>
            <button type="button" onClick={() => ending(phrase.rest)} data-testid="sample-home">
              Hear it come home
            </button>
          </div>
          <button
            type="button"
            class="primary"
            data-testid="try-it"
            onClick={() => {
              began.current = performance.now();
              // The one that was just heard with its ending would be no question any more.
              const other = makeHome(level, roll);
              setQuestion(other);
              ask(other);
            }}
          >
            Got it, ask me
          </button>
        </>
      )}
      {(phase === 'ask' || phase === 'told') && (
        <>
          <p class="prompt">Which note does this tune want to end on?</p>
          <button
            type="button"
            class={`ear-hear${player.isOn ? ' on' : ''}`}
            onClick={() => void player.play(question.piece)}
            data-testid="hear"
          >
            <Waves />
            {player.isOn ? 'Listen' : 'Hear it again'}
          </button>
          <Keyboard
            low={low}
            high={low + 12}
            marked={
              phase === 'told'
                ? [phrase.rest]
                : tried !== null && tried >= low && tried <= low + 12
                  ? [tried]
                  : []
            }
            missed={
              phase === 'told' && !isRight && tried !== null ? nearest(tried % 12, low + 6) : null
            }
            computerKeys={phase === 'ask'}
          />
        </>
      )}
      {phase === 'ask' && (
        <>
          <p class="small muted" role="status" data-testid="tried">
            {tried === null
              ? 'Try as many keys as you like.'
              : `You are on ${noteName(tried, { octave: false })}. Try others, or take this one.`}
          </p>
          <div class="row">
            <button
              type="button"
              disabled={tried === null}
              onClick={() => ending(tried!)}
              data-testid="try-ending"
            >
              Hear the tune end on it
            </button>
            <button
              type="button"
              class="primary"
              disabled={tried === null}
              onClick={answer}
              data-testid="take"
            >
              This is home
            </button>
          </div>
        </>
      )}
      {phase !== 'teach' && <Beads of={HOMES.tunes} answered={answered} />}
      {!inParts && phase === 'ask' && answered.length === 0 && (
        <LevelPick
          level={level}
          words={LEVELS}
          onPick={(picked) => {
            setLevel(picked);
            const other = makeHome(picked, roll);
            setQuestion(other);
            ask(other);
          }}
        />
      )}
      {phase === 'told' && tried !== null && (
        <Told testId="home-told" isRight={isRight}>
          <p>
            {isRight ? (
              <>
                Yes, <strong>{noteName(phrase.rest, { octave: false })}</strong>. The tune is at
                rest: it is in {noteName(phrase.rest, { octave: false })} {phrase.mode}.
              </>
            ) : (
              <>
                Home is <strong>{noteName(phrase.rest, { octave: false })}</strong>, the key with
                the dot. {PLACES[placeInKey(tried, phrase) ?? 0]}
              </>
            )}
          </p>
          <div class="row">
            {!isRight && (
              <HearButton testId="proof-yours" onClick={() => ending(tried)}>
                Ending on yours
              </HearButton>
            )}
            <HearButton testId="proof-home" onClick={() => ending(phrase.rest)}>
              Coming home
            </HearButton>
          </div>
          <button type="button" class="primary" ref={goOn} onClick={next} data-testid="go-on">
            {answered.length < HOMES.tunes ? 'Next tune' : 'Go on'}
          </button>
        </Told>
      )}
      {phase === 'done' && end && (
        <RoundEnd {...end} words={LEVELS} inParts={inParts} onDone={onDone} />
      )}
    </div>
  );
}

/** What the note that was taken for home is instead, by its place in the scale. 0 stands for none. */
const PLACES: Readonly<Record<number, string>> = {
  0: 'Yours does not belong to the scale of this tune at all.',
  2: 'Yours is the second note of the scale. It leans down on home: play the two one after the other.',
  3: 'Yours is the third note of the scale. It belongs to the home chord, so it sounds settled, but a tune can still go on from there.',
  4: 'Yours is the fourth note of the scale, a place to pass through. It wants to fall to the third.',
  5: 'Yours is the fifth note of the scale. After home it is the most settled of all, and the easiest to take for it.',
  6: 'Yours is the sixth note of the scale. It hangs above the fifth and wants to sink back to it.',
  7: 'Yours is the seventh note of the scale, one key below home. No other leans on it so strongly: play the two one after the other.',
};
