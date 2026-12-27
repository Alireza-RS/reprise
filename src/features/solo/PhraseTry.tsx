// One phrase of a solo, heard and answered: it sounds, as slow as one likes,
// then the learner sings it back, and both lines are laid over each other.

import { signal, useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { viewWindow } from '../../app/host';
import { prefs } from '../../app/state';
import { audio, audioReady, feedbackSound, playRecorded, type Playing } from '../../audio/engine';
import { micSampleRate, micState, onMicFrame } from '../../audio/mic';
import { Outcome } from '../../drills/common';
import type { DrillResult } from '../../drills/types';
import { answerTo, type Answer } from '../../engine/solo/answer';
import { apart, type Flip } from '../../engine/solo/flips';
import { heldIn } from '../../engine/solo/notes';
import { sungIn } from '../../engine/solo/phrases';
import { nameOfPhrase, phraseOf, type Known, type Solo } from '../../engine/solo/solo';
import { middle, type VoicePoint } from '../../engine/voice/line';
import { Dock } from '../../ui/Dock';
import { Lines, Named, spoken } from '../../ui/farsi';
import { isOwn, useHearing } from '../voice/hearing';
import { hearsItself } from '../voice/itself';
import { MicGate, useResultInView } from '../voice/parts';
import { useDrone } from './drone';
import { fineOf, heardAt } from './keep';
import { PhrasePicture } from './Picture';
import { aboutLeaps, DONE as FINISHED, ONE_MOMENT, STOP, toldOf, type Told } from './words';

/** How fast a phrase is played: chosen for one, it stays for the next. */
export const SPEEDS = [1, 0.75, 0.5, 0.35] as const;
const speed = signal<number>(1);
const SAID: Record<number, Both> = {
  1: ['همان‌طور که خوانده', 'As sung'],
  0.75: ['سه‌چهارم', 'Three quarters'],
  0.5: ['نصف', 'Half'],
  0.35: ['یک‌سوم', 'A third'],
};

/** Somebody who has begun is done after so much silence, in ms. Somebody who has not yet sung much is given longer. */
const DONE = 1700;
const NOT_YET = 4000;
/** Nobody has begun for so long, in ms. */
const NOBODY = 12_000;
/** Softer than this all the way through it was only the room. (1 is the loudest there can be.) */
const ROOM = 0.004;
/** So many ms of voice each point of the line stands for while somebody sings. */
const POINT = 10.7;

const AGAIN: Both = ['دوباره', 'Again'];
/** What is going on, while it goes on. */
const GOES_ON = {
  ready: ONE_MOMENT,
  playing: ['گوش کن', 'Listen'],
  singing: ['نوبت توست. عجله نکن.', 'Your turn. Take your time.'],
  looking: ['ببینیم چه خواندی…', 'Let us see what you sang…'],
} satisfies Record<string, Both>;

interface Tried {
  answer: Answer | null;
  told: Told | null;
  flips: readonly Flip[];
  result: DrillResult | null;
  sound: Float32Array;
  rate: number;
}

export function PhraseTry(props: {
  id: string;
  solo: Solo;
  known: Known & { home: number };
  /** Which phrase, counted from 0. */
  k: number;
  onMove: (cents: number) => void;
  /** What leads on from a try, by whether it went well. Null where another try does. */
  onward: (isRight: boolean) => { says: Both; go: (result: DrillResult) => void } | null;
}) {
  const { id, solo, known, k, onMove, onward } = props;
  const span = solo.phrases[k]!;
  const moved = solo.moved ?? 0;
  const phrase = useMemo(() => phraseOf(known, span, k), [known, k]);
  const { home, rungs } = known;

  const [phase, setPhase] = useState<'rest' | 'ready' | 'playing' | 'singing' | 'looking'>('rest');
  const [isMissing, setMissing] = useState(false);
  const [tried, setTried] = useState<Tried | null>(null);
  const [isReplaying, setReplaying] = useState(false);
  const at = useSignal<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const live = useRef({
    isHere: true,
    /** Counts what was asked for, so that nothing comes back that is not wanted any more. */
    turn: 0,
    playing: null as (Playing & { speed: number }) | null,
    blocks: null as Float32Array[] | null,
    since: 0,
    isPrivate: null as boolean | null,
  });
  const drone = useDrone(home + moved / 100);
  const { drill, showPicture } = useResultInView(!!tried);
  const startedAt = useRef(performance.now());

  const quiet = () => {
    const now = live.current;
    now.turn += 1;
    now.playing?.stop();
    now.playing = null;
    now.blocks = null;
    at.value = null;
    setReplaying(false);
  };
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    return () => {
      live.current.isHere = false;
      quiet();
    };
  }, []);
  const stop = () => {
    quiet();
    drone.rest(false);
    setPhase('rest');
  };

  // ---- it sounds ----

  /** Plays the phrase, and then goes on with something. */
  const sound = async (then: () => void, how = speed.value) => {
    quiet();
    showPicture();
    setTried(null);
    setMissing(false);
    const { turn } = live.current;
    const isWanted = () => live.current.isHere && live.current.turn === turn;
    setPhase('ready');
    await audioReady();
    const buffer = await heardAt(id, solo, known.line, span, { speed: how, cents: moved }).catch(
      () => null,
    );
    if (!isWanted()) return;
    if (!buffer) {
      setMissing(true);
      return setPhase('rest');
    }
    const ended = () => {
      if (!isWanted()) return;
      live.current.playing = null;
      at.value = null;
      then();
    };
    // Somebody who answers at once is heard at once: what comes after the singer's last note is silence.
    const sounds = (phrase.line.at(-1)?.ms ?? 0) / 1000 / how;
    const playing = playRecorded(buffer, audio().currentTime + 0.06, ended, sounds);
    live.current.playing = { ...playing, speed: how };
    setPhase('playing');
  };

  // ---- the learner answers ----

  const hearing = useHearing(
    (heard, now) => {
      const { blocks, since } = live.current;
      if (!blocks) return;
      const { points } = heard;
      const last = points.at(-1)?.ms ?? null;
      const sung = points.length * POINT;
      const isMuch = sung >= 0.5 * sungIn(phrase.melody);
      if (last === null ? now - since > NOBODY : now - last > (isMuch ? DONE : NOT_YET)) judge();
    },
    { besideApp: drone.isOn && live.current.isPrivate === true },
  );
  useLayoutEffect(
    () =>
      onMicFrame(({ samples, audioTime }) => {
        const { blocks, isPrivate } = live.current;
        // (A drone in the learner's headphones is no reason to stop listening.)
        blocks?.push(!isPrivate && isOwn(audioTime) ? new Float32Array(samples.length) : samples);
      }),
    [],
  );

  const listen = async () => {
    quiet();
    showPicture();
    setTried(null);
    const now = live.current;
    const { turn } = now;
    if (drone.isOn && now.isPrivate === null) {
      setPhase('ready');
      await audioReady();
      now.isPrivate = !(await hearsItself(Math.round(home + moved / 100)));
      if (!now.isHere || now.turn !== turn) return;
    }
    // What comes out of a loudspeaker would be taken for singing.
    drone.rest(!now.isPrivate);
    hearing.clear();
    now.blocks = [];
    now.since = performance.now();
    setPhase('singing');
  };

  const judge = () => {
    const now = live.current;
    const { blocks } = now;
    if (!blocks) return;
    now.blocks = null;
    drone.rest(false);
    setPhase('looking');
    const rate = micSampleRate();
    const all = new Float32Array(blocks.reduce((sum, block) => sum + block.length, 0));
    let from = 0;
    for (const block of blocks) {
      all.set(block, from);
      from += block.length;
    }
    // (The page says first that it looks, and then it looks.)
    window.setTimeout(() => {
      if (!now.isHere) return;
      const line = fineOf(all, rate);
      const { flips, melody } = apart(line);
      const isRoom = line.every(({ level }) => level < ROOM);
      const answer =
        isRoom || line.length === 0
          ? null
          : answerTo(
              phrase,
              { melody, flips, notes: heldIn(melody) },
              { rungs, home, moved: moved / 100, within: prefs.value.singWithin },
            );
      const told = answer && toldOf(phrase, answer);
      const [first, last] = [line[0]?.ms ?? 0, line.at(-1)?.ms ?? 0];
      const cut = (ms: number) => Math.round((ms / 1000) * rate);
      setTried({
        answer,
        told,
        flips,
        sound: all.slice(Math.max(0, cut(first - 200)), cut(last + 300)),
        rate,
        result:
          answer && told
            ? {
                correct: told.isRight,
                grade: told.isClean ? 3 : told.isRight ? 2 : 1,
                ms: performance.now() - startedAt.current,
                source: 'mic',
                wrong: answer.notes.length - answer.met,
                total: answer.notes.length,
                on: nameOfPhrase(id, span),
              }
            : null,
      });
      if (told) feedbackSound(told.isRight);
      setPhase('rest');
    }, 30);
  };

  const hearMe = () => {
    if (!tried) return;
    if (isReplaying) return stop();
    quiet();
    const { sound: samples, rate } = tried;
    const buffer = new AudioBuffer({ length: Math.max(1, samples.length), sampleRate: rate });
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const playing = playRecorded(buffer, audio().currentTime + 0.05, () => {
      if (live.current.isHere) stop();
    });
    live.current.playing = { ...playing, speed: 0 };
    setReplaying(true);
  };

  // ---- the picture ----

  const isMoving = phase === 'playing' || phase === 'singing';
  useLayoutEffect(() => {
    if (phase !== 'playing') return;
    const view = viewWindow();
    let frame = 0;
    const step = () => {
      const { playing } = live.current;
      at.value = playing && playing.speed > 0 ? playing.position() * playing.speed : null;
      frame = view.requestAnimationFrame(step);
    };
    frame = view.requestAnimationFrame(step);
    return () => {
      view.cancelAnimationFrame(frame);
      at.value = null;
    };
  }, [phase]);

  /** The learner's line: as it was judged, or while it is sung as it comes, begun where the singer begins. */
  const centre = useMemo(() => middle(phrase.melody.map(({ midi }) => midi)), [phrase]);
  const mine = (): readonly VoicePoint[] => {
    if (tried) return tried.answer?.laid ?? [];
    if (phase !== 'singing') return [];
    const { points } = hearing;
    const first = points[0];
    if (!first) return [];
    const off = middle(points.map(({ midi }) => midi)) - moved / 100 - centre;
    const lift = moved / 100 + 12 * Math.round(off / 12);
    const begins = phrase.melody[0]?.ms ?? 0;
    return points.map((point) => ({
      ...point,
      ms: point.ms - first.ms + begins,
      midi: point.midi - lift,
    }));
  };

  const isResting = phase === 'rest';
  // To hear it takes no microphone. Only the answer does.
  const canSing = micState.value === 'on';
  const lead = tried?.result && onward(tried.result.correct);
  const slower = SPEEDS.find((one) => one < speed.value);
  const leaps = aboutLeaps(phrase.flips, tried?.result ? tried.flips : null);
  const both = () => void sound(() => void listen());
  const { told } = tried ?? {};
  return (
    <div
      class="drill solo-try"
      ref={drill}
      data-testid="solo-try"
      data-phase={phase}
      data-met={tried?.answer ? `${tried.answer.met}/${tried.answer.notes.length}` : ''}
      data-by={tried?.answer ? tried.answer.by.toFixed(2) : ''}
    >
      <PhrasePicture
        phrase={phrase}
        rungs={rungs}
        home={home}
        mine={mine}
        marks={tried?.answer?.notes}
        at={at}
        isRunning={isMoving}
      />
      <div class="solo-key">
        <span class="is-singer">خواننده</span>
        {(tried?.answer || phase === 'singing') && <span class="is-you">تو</span>}
        <Lines
          of={[
            'خط‌های افقی پرده‌های این خواننده‌اند، و عددها فاصله تا خانه، به سِنت.',
            'The lines across are the steps of this singer, and the numbers the distance from home, in cents.',
          ]}
        />
      </div>
      <div class="row" role="group" aria-label={spoken(['با چه سرعتی', 'How fast'])}>
        {SPEEDS.map((one) => (
          <button
            type="button"
            class={`chip${speed.value === one ? ' on' : ''}`}
            aria-pressed={speed.value === one}
            onClick={() => (speed.value = one)}
            data-testid={`speed-${one}`}
          >
            <Named of={SAID[one]!} />
          </button>
        ))}
        <button
          type="button"
          class={`chip${drone.isOn ? ' on' : ''}`}
          aria-pressed={drone.isOn}
          onClick={drone.turn}
          data-testid="drone"
        >
          <Named
            of={
              drone.isFetching
                ? ['ویولن‌سل در راه است…', 'The cello is on its way…']
                : ['واخوان', 'Hold the home note']
            }
          />
        </button>
      </div>
      {isMissing && (
        <div class="note-box bad" data-testid="solo-missing">
          <Lines
            of={[
              'صدای این آواز روی این دستگاه نیست، پس اینجا شنیده نمی‌شود. فایل‌های بزرگ گاهی در راهِ دستگاهی به دستگاه دیگر جا می‌مانند.',
              'The sound of this one is not on this device, so it cannot be heard here. Large files are sometimes left behind on the way from one device to another.',
            ]}
          />
        </div>
      )}
      {!tried && (
        <Dock playing={!isResting}>
          {isResting ? (
            <div class="row">
              {canSing && (
                <button
                  type="button"
                  class="primary big"
                  ref={button}
                  onClick={both}
                  data-testid="hear-and-sing"
                >
                  <Named of={['گوش کن، بعد بخوان', 'Hear it, then sing it']} />
                </button>
              )}
              <button
                type="button"
                class={canSing ? '' : 'primary big'}
                onClick={() => void sound(() => setPhase('rest'))}
                data-testid="only-hear"
              >
                <Named of={canSing ? ['فقط گوش کن', 'Only hear it'] : ['گوش کن', 'Hear it']} />
              </button>
              {canSing && (
                <button type="button" onClick={() => void listen()} data-testid="only-sing">
                  <Named of={['فقط بخوان', 'Only sing it']} />
                </button>
              )}
            </div>
          ) : (
            <div class="row">
              <span role="status">
                <Named of={GOES_ON[phase]} />
              </span>
              {phase === 'singing' && (
                <button type="button" class="primary" onClick={judge} data-testid="sung-it">
                  <Named of={FINISHED} />
                </button>
              )}
              <button type="button" class="quiet" onClick={stop} data-testid="stop-solo">
                <Named of={STOP} />
              </button>
            </div>
          )}
        </Dock>
      )}
      {isResting && !canSing && <MicGate isAside />}
      {tried && (
        <>
          {tried.result && told ? (
            <Outcome
              key={tried.result.ms}
              result={tried.result}
              auto={false}
              isPlaced
              label={<Named of={lead?.says ?? AGAIN} />}
              onNext={() => (lead ? lead.go(tried.result!) : both())}
            >
              <div data-testid="solo-said">
                <p class="fa">
                  <strong>{told.head[0]}</strong> {told.more.map(([fa]) => fa).join(' ')}
                </p>
                <p class="en" lang="en" dir="ltr">
                  <strong>{told.head[1]}</strong> {told.more.map(([, en]) => en).join(' ')}
                </p>
              </div>
            </Outcome>
          ) : (
            <div class="note-box" data-testid="solo-said">
              <Lines
                of={[
                  'صدایت کم رسید. کمی بلندتر بخوان، یا به میکروفن نزدیک‌تر شو.',
                  'Too little of your voice came through. Sing a little louder, or nearer to the microphone.',
                ]}
              />
            </div>
          )}
          <div class="row">
            {(lead || !tried.result) && (
              <button type="button" onClick={both} data-testid="again-solo">
                <Named of={AGAIN} />
              </button>
            )}
            {told && !told.isRight && !told.isElsewhere && slower && (
              <button
                type="button"
                onClick={() => {
                  speed.value = slower;
                  both();
                }}
                data-testid="slower-solo"
              >
                <Named of={['آهسته‌تر بشنو', 'Hear it slower']} />
              </button>
            )}
            {told?.isElsewhere && (
              <button
                type="button"
                onClick={() => {
                  onMove(moved + Math.round(100 * tried.answer!.by));
                  setTried(null);
                }}
                data-testid="move-solo"
              >
                <Named of={['بیاورش همان‌جا که من خواندم', 'Bring it to where I sang it']} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                showPicture();
                hearMe();
              }}
              data-testid="hear-self"
            >
              <Named of={isReplaying ? STOP : ['صدای خودت را بشنو', 'Hear yourself']} />
            </button>
          </div>
        </>
      )}
      {leaps && (
        <div class="left" data-testid="about-flips">
          <Lines of={leaps} />
        </div>
      )}
      {drone.isOn && live.current.isPrivate === false && (
        <div class="left">
          <Lines
            of={[
              'وقتی می‌خوانی واخوان ساکت می‌شود، چون میکروفن آن را هم می‌شنود. با هدفون می‌ماند.',
              'The home note falls silent while you sing, because the microphone would hear it too. With headphones on it stays.',
            ]}
          />
        </div>
      )}
    </div>
  );
}
