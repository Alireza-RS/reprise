// Tapping along with music that nobody has heard before: three pieces, one
// after the other. The speed that was tapped is held against the true one.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { learner, prefs } from '../../app/state';
import { micState, setMicTaps, startMic } from '../../audio/mic';
import type { DrillProps, DrillResult } from '../../drills/types';
import type { Sounding } from '../../engine/ear/games';
import { GROOVES, judgeTaps, makeGroove, TAPS, type TapVerdict } from '../../engine/ear/groove';
import { endOfRound, levelFor } from '../../engine/ear/round';
import { paceWord } from '../../engine/listen/tempo';
import { dice } from '../../engine/random';
import { taps } from '../../input/hub';
import { Dock } from '../../ui/Dock';
import { SignButton } from '../../ui/Sign';
import { TapPad } from '../../ui/TapPad';
import { anySeed, RoundEnd } from './Choose';
import { Beads, HearButton, LevelLine, LevelPick, Told } from './parts';
import { usePlayer } from './sound';

const PIECES = 3;

const LEVELS = [
  'A low note on every beat',
  'A low note on every other beat',
  'Chords only at the beginning of a bar',
  'The music stops, and you go on alone',
] as const;

/** How long after the last tap was wanted nothing under a finger may react, in ms: hands go on for a beat or two. */
const SETTLE = 900;

export function TapAlong({ def, fresh, inParts, onDone }: DrillProps) {
  const player = usePlayer();
  const [roll] = useState(() => dice(anySeed()));
  const [level, setLevel] = useState(() => levelFor(learner().get(def.id), GROOVES, !inParts));
  const [groove, setGroove] = useState(() => makeGroove(level, roll));
  const [phase, setPhase] = useState<'ready' | 'play' | 'read' | 'done'>('ready');
  const [verdicts, setVerdicts] = useState<readonly TapVerdict[]>([]);
  const [count, setCount] = useState(0);
  /** Whether the music has stopped and the beat has to be kept up without it. */
  const [isAlone, setAlone] = useState(false);
  const [canGoOn, setCanGoOn] = useState(false);
  const times = useRef<number[]>([]);
  const alone = useRef(false);
  const playing = useRef(false);
  const timer = useRef(0);
  const began = useRef(performance.now());
  const [end, setEnd] = useState<{ result: DrillResult; next: number } | null>(null);
  const main = useRef<HTMLButtonElement>(null);
  const last = verdicts.at(-1);

  const read = () => {
    if (!playing.current) return;
    playing.current = false;
    window.clearTimeout(timer.current);
    player.stop();
    setMicTaps(false);
    setVerdicts((before) => [...before, judgeTaps(times.current, groove.bpm)]);
    setPhase('read');
    setCanGoOn(false);
    timer.current = window.setTimeout(() => setCanGoOn(true), SETTLE);
  };

  const start = (of = groove) => {
    times.current = [];
    alone.current = false;
    playing.current = true;
    setCount(0);
    setAlone(false);
    setPhase('play');
    void player.play(of.piece, {
      moments: [of.end],
      onMoment: () => {
        if (!of.goesOn) return;
        alone.current = true;
        setAlone(true);
        // Before this moment the microphone would have heard the music itself.
        setMicTaps(prefs.value.micTaps && micState.value === 'on');
      },
      onEnd: () => {
        // Long enough for all the taps there can be at this speed, and a little more.
        const left = of.goesOn ? ((TAPS + 4) * 60_000) / of.bpm : 1500;
        timer.current = window.setTimeout(read, left);
      },
    });
  };

  const next = () => {
    window.clearTimeout(timer.current);
    if (verdicts.length < PIECES) {
      const other = makeGroove(level, roll);
      setGroove(other);
      return start(other);
    }
    const wrong = verdicts.filter((one) => !one.isRight).length;
    const round = { wrong, of: PIECES, level };
    const { result, next: after } = endOfRound(round, learner().get(def.id), GROOVES, !inParts);
    setEnd({ result: { ...result, ms: performance.now() - began.current }, next: after });
    setPhase('done');
  };

  // Attached before the first paint, so that no tap is lost.
  useLayoutEffect(
    () =>
      taps.subscribe((event) => {
        if (!playing.current) return;
        // Where the music stops, it is the beat without it that is asked for.
        if (groove.goesOn && !alone.current) return;
        times.current.push(event.t);
        setCount(times.current.length);
        if (times.current.length >= TAPS) read();
      }),
    [groove],
  );
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(timer.current);
      setMicTaps(false);
    };
  }, []);
  // Claps can only count when somebody listens for them.
  useEffect(() => {
    if (groove.goesOn && prefs.value.micTaps) void startMic();
  }, [groove.goesOn]);
  useEffect(() => {
    if (canGoOn) main.current?.focus({ preventScroll: true });
  }, [canGoOn]);

  /** The same music with a click on every beat. */
  const withClicks = () => {
    const beat = 60 / groove.bpm;
    const clicks = Array.from({ length: 12 }, (_, i): Sounding => ({
      at: i * beat,
      click: 'other',
    }));
    void player.play([...groove.piece.filter((one) => one.at < 12 * beat), ...clicks]);
  };

  return (
    <div
      class="drill ear"
      data-testid="drill-ear-tempo"
      data-phase={phase}
      data-level={level}
      data-asked={verdicts.length}
      data-taps={count}
      data-relation={phase === 'read' ? last?.relation : undefined}
    >
      {phase !== 'done' && <LevelLine level={level} words={LEVELS} needed={GROOVES.needed} />}
      {phase !== 'done' && (
        <p class="prompt">
          {fresh && phase === 'ready' ? 'New: ' : ''}Tap along with the beat of the music.
        </p>
      )}
      {fresh && phase === 'ready' && (
        <p class="left" data-testid="teach">
          The beat is what your foot would tap. Listen for a moment before you begin, then tap once
          on every beat until the app has heard enough. There are three short pieces, each at a
          speed of its own.
        </p>
      )}
      {(phase === 'ready' || phase === 'play') && (
        <Dock playing={phase === 'play'}>
          {phase === 'ready' && (
            <SignButton
              class="primary big"
              at={main}
              onClick={() => start()}
              sign="play"
              says="Play"
              data-testid="start-run"
            />
          )}
          {phase === 'play' && (
            <p role="status" data-testid="tap-status">
              {isAlone
                ? 'Now without the music. Keep it going.'
                : groove.goesOn
                  ? 'Find the beat. In a moment the music stops.'
                  : count === 0
                    ? 'Find the beat, then tap.'
                    : `Good. ${TAPS - count} more.`}
            </p>
          )}
          <TapPad disabled={phase !== 'play'} />
        </Dock>
      )}
      {phase === 'ready' && (
        <p class="small muted" data-testid="tap-with">
          Tap the big button, press the space bar, or play any key on your keyboard.
          {!prefs.value.micTaps
            ? ''
            : groove.goesOn
              ? ' Claps count as soon as the music has stopped.'
              : ' Claps do not count here: the microphone cannot tell them from the music.'}
        </p>
      )}
      <Beads of={PIECES} answered={verdicts.map((one) => one.isRight)} />
      {!inParts && phase === 'ready' && (
        <LevelPick
          level={level}
          words={LEVELS}
          onPick={(picked) => {
            setLevel(picked);
            setGroove(makeGroove(picked, roll));
          }}
        />
      )}
      {phase === 'read' && last && (
        <Told testId="tap-read" isRight={last.isRight}>
          <p>
            <TapWords verdict={last} bpm={groove.bpm} />
          </p>
          <div class="row">
            <HearButton testId="with-clicks" onClick={withClicks}>
              With the beat clicked
            </HearButton>
            <button
              type="button"
              class="primary"
              ref={main}
              disabled={!canGoOn}
              onClick={next}
              data-testid="go-on"
            >
              {verdicts.length < PIECES ? 'Next piece' : 'Go on'}
            </button>
          </div>
        </Told>
      )}
      {phase === 'done' && end && (
        <RoundEnd {...end} words={LEVELS} inParts={inParts} onDone={onDone} />
      )}
    </div>
  );
}

/** What the taps came to, beside the true speed. */
function TapWords(props: { verdict: TapVerdict; bpm: number }) {
  const { verdict, bpm } = props;
  const truth = (
    <>
      The music goes at <strong>{bpm}</strong> beats a minute, {paceWord(bpm)}.
    </>
  );
  if (verdict.bpm === null) return <>Too few taps to read a speed from. {truth}</>;
  const yours = Math.round(verdict.bpm);
  if (!verdict.isEven && verdict.relation !== 'different')
    return (
      <>You found the speed, but the taps came unevenly. {truth} Let each tap wait for its beat.</>
    );
  if (verdict.relation === 'same')
    return (
      <>
        You tapped <strong>{yours}</strong>. {truth}
      </>
    );
  if (verdict.relation !== 'different')
    return (
      <>
        You tapped <strong>{yours}</strong>, {verdict.relation === 'half' ? 'half' : 'twice'} the
        speed as I counted it. {truth} Both are right: nothing in the sound says which pulse is the
        beat.
      </>
    );
  return (
    <>
      You tapped <strong>{yours}</strong>. {truth} Listen for what comes back evenly, most of all
      the low notes.
    </>
  );
}
