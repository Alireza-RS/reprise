// One phrase of a solo, heard and answered: it sounds, as slow as one likes,
// then the learner sings it back, and both lines are laid over each other.
// There is one thing to do at a time, and one large button for it. What makes
// it easier is folded away under the picture.

import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { micTrouble } from '../../app/micwords';
import { useSpace, type PlayerState } from '../../app/space';
import { learner, prefs } from '../../app/state';
import { audio, audioReady, feedbackSound, playRecorded, type Playing } from '../../audio/engine';
import { micSampleRate, micState, onMicFrame, startMic } from '../../audio/mic';
import { Outcome } from '../../drills/common';
import type { DrillResult } from '../../drills/types';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import { answerTo, type Answer } from '../../engine/solo/answer';
import { apart, type Flip } from '../../engine/solo/flips';
import { heldIn } from '../../engine/solo/notes';
import { sungIn } from '../../engine/solo/phrases';
import { nameOfPhrase, phraseOf, type Known, type Solo } from '../../engine/solo/solo';
import { middle, type VoicePoint } from '../../engine/voice/line';
import { takeOver } from '../../ui/demos/kit';
import { Dock } from '../../ui/Dock';
import { Lines, Named, useFarsi, useSpoken } from '../../ui/farsi';
import { Fold } from '../../ui/Fold';
import { PlayButton, SignButton } from '../../ui/Sign';
import { isOwn, useHearing } from '../voice/hearing';
import { hearsItself } from '../voice/itself';
import { useResultInView } from '../voice/parts';
import { useDrone } from './drone';
import { doneOn, fineOf, heardAt, isAsked, pageOf } from './keep';
import { PhrasePicture } from './Picture';
import { Piece } from './sounding';
import {
  aboutLeaps,
  AGAIN,
  DONE as FINISHED,
  GO_ON,
  HALT,
  LISTEN,
  NOT_HERE,
  ONE_MOMENT,
  STOP,
  TO_MY_VOICE,
  toldOf,
  tooShort,
  type Told,
} from './words';

/** How fast a phrase is played: chosen for one, it stays for the next. */
export const SPEEDS = [1, 0.75, 0.5, 0.35] as const;
const speed = signal<number>(1);
const SAID: Record<number, Both> = {
  1: ['عادی', 'As it is'],
  0.75: ['یه کم آهسته‌تر', 'A little slower'],
  0.5: ['نصف سرعت', 'Half as fast'],
  0.35: ['خیلی آهسته', 'Very slow'],
};

/** Somebody who has begun is done after so much silence, in ms. Somebody who has not yet sung much is given longer. */
const DONE = 1700;
const NOT_YET = 4000;
/** Nobody has begun for so long, in ms. */
const NOBODY = 12_000;
/** Softer than this all the way through it was only the room. (1 is the loudest there can be.) */
const ROOM = 0.004;
/** From so many seconds on somebody did sing, even where it was too little to be judged. */
const SOMETHING = 0.3;
/** So many ms of voice each point of the line stands for while somebody sings. */
const POINT = 10.7;
/** After so many phrases that went well. */
const KNOWS_THE_PICTURE = 3;

/** Beside the button that says that it was sung to the end: this one leaves it, and nothing is judged. */
const LEAVE_IT: Both = ['ولش کن', 'Never mind'];
/** What there is to do: before the phrase was heard, and after. */
const HEAR_IT: Both = ['اول فقط گوش کن.', 'First just listen.'];
const SING_IT: Both = ['حالا همون رو بخون، فقط با «آ».', 'Now sing the same, just on “ah”.'];
/** What somebody has to know who is new to this. */
const THE_LINE: Both = [
  'این نمودار صداست: هر چی خط بالاتر می‌ره، صدا هم بالاتر می‌ره. جاهایی که پهنه، خواننده نت رو می‌کشه. موج‌های ریز لرزش صداست، لازم نیست تقلیدش کنی.',
  'This is the graph of the voice: the higher the line goes, the higher the voice. Where it is wide, the singer holds the note. The small waves are the trembling of the voice: there is no need to imitate them.',
];
/** (That is an octave, and nobody has to know the word for it here.) */
const ANY_OCTAVE: Both = [
  'اگه برات زیادی بالا یا پایینه، همون رو با صدای خودت بخون، مثل وقتی که یه زن و یه مرد یه آهنگ رو با هم می‌خونن. اون هم درسته.',
  'If it is too high or too low for you, sing the same in your own voice, the way a woman and a man sing one song together. That is right too.',
];
/** Where it was said how many of them a note was off. */
const THE_KEYS: Both = [
  'کلیدهای پیانو رو سفید و سیاه با هم می‌شمریم.',
  'The keys of the piano are counted white and black together.',
];
const ALLOW_IT: Both = [
  'بار اول باید به میکروفن اجازه بدی. صدات از گوشی یا کامپیوتر خودت بیرون نمی‌ره.',
  'The first time you have to allow the microphone. Your voice does not leave this device.',
];
/** What is going on, while it goes on. */
const GOES_ON = {
  ready: ONE_MOMENT,
  playing: LISTEN,
  halted: [
    'هر جای نمودار رو بزنی، از همون‌جا می‌شنوی.',
    'Press anywhere in the graph to hear it from there.',
  ],
  asking: [
    'میکروفن داره روشن می‌شه… اگه پرسید، اجازه بده.',
    'Waiting for the microphone… If you are asked, allow it.',
  ],
  singing: [
    'بخون، عجله نکن. تموم که شد، خودش می‌فهمه.',
    'Sing, and take your time. The app notices when you are done.',
  ],
  looking: ['ببینیم چطور خوندی…', 'Let us see how you sang it…'],
} satisfies Record<string, Both>;

/** What the space bar finds. */
const TO_THE_SPACE_BAR: Record<'rest' | keyof typeof GOES_ON, PlayerState> = {
  rest: null,
  ready: 'plays',
  playing: 'plays',
  halted: 'waits',
  asking: 'busy',
  singing: 'busy',
  looking: 'busy',
};

const oneAfterAnother = (all: readonly Both[]): Both => [
  all.map(([fa]) => fa).join(' '),
  all.map(([, en]) => en).join(' '),
];

interface Tried {
  /** For so many seconds somebody sang. */
  sung: number;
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
  /** Leaves a phrase that does not go well yet for the next one. */
  onSkip?: (() => void) | undefined;
  /** What else makes it easier. */
  children?: ComponentChildren;
}) {
  const { id, solo, known, k, onMove, onward, onSkip } = props;
  const span = solo.phrases[k]!;
  const moved = solo.moved ?? 0;
  const phrase = useMemo(() => phraseOf(known, span, k), [known, k]);
  const { home, rungs } = known;

  /** Whoever has sung a few phrases well knows how to read the picture. */
  const [isNew] = useState(() => (learner().get(SOLO_SKILL)?.on?.size ?? 0) < KNOWS_THE_PICTURE);
  const [phase, setPhase] = useState<'rest' | keyof typeof GOES_ON>('rest');
  const [hasHeard, setHeard] = useState(false);
  const [isMissing, setMissing] = useState(false);
  const [tried, setTried] = useState<Tried | null>(null);
  const [isReplaying, setReplaying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const live = useRef({
    isHere: true,
    /** Counts what was asked for, so that nothing comes back that is not wanted any more. */
    turn: 0,
    playing: null as Playing | null,
    /** The phrase as it was heard last, how fast, and what comes after it. */
    piece: null as Piece | null,
    how: 0,
    then: () => undefined as void,
    /** Where a finger holds it before it was heard at all, in seconds of the recording. */
    held: null as number | null,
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
    now.piece?.halt();
    now.held = null;
    now.blocks = null;
    setReplaying(false);
  };
  const rest = () => setPhase('rest');
  const stop = () => {
    quiet();
    drone.rest(false);
    rest();
  };
  // In a lesson something else may be sounding, or may want to sound while this does.
  const latestStop = useRef(stop);
  latestStop.current = stop;
  const [makeWay] = useState(() => () => {
    if (live.current.isHere) latestStop.current();
  });
  useEffect(
    () => () => {
      live.current.isHere = false;
      quiet();
    },
    [],
  );
  useEffect(() => {
    if (phase === 'rest') button.current?.focus({ preventScroll: true });
  }, [phase]);
  /** What comes next without another press: the one that led to this phrase may have asked to hear it. */
  const [comes] = useState(() => ({ next: isAsked(pageOf(id), k) ? 'hear' : 'rest' }));
  // Moved to another height it is to be heard anew.
  useEffect(() => {
    const { next } = comes;
    comes.next = 'rest';
    live.current.piece = null;
    setTried(null);
    setHeard(false);
    if (next === 'hear') void sound(rest);
    else if (next === 'both') both();
    else stop();
  }, [moved]);

  // ---- it sounds ----

  /** Plays the phrase, from its beginning or from a moment of the recording on, and then goes on with something. */
  const sound = async (then: () => void, from = span[0]) => {
    takeOver(makeWay);
    const now = live.current;
    const how = speed.value;
    quiet();
    now.then = then;
    if (from === span[0]) {
      showPicture();
      setTried(null);
    }
    setMissing(false);
    const { turn } = now;
    const isWanted = () => now.isHere && now.turn === turn;
    if (!now.piece || now.how !== how) {
      setPhase('ready');
      now.held = from;
      now.piece = null;
      await audioReady();
      const asked = heardAt(id, solo, known.line, span, { speed: how, cents: moved });
      const buffer = await asked.catch(() => null);
      if (!isWanted()) return;
      if (!buffer) {
        setMissing(true);
        return stop();
      }
      // Somebody who answers at once is heard at once: what comes after the singer's last note is silence.
      const sounds = (phrase.line.at(-1)?.ms ?? 0) / 1000;
      now.piece = new Piece(buffer, span[0], how, () => now.isHere && now.then(), sounds);
      now.how = how;
    }
    await audioReady();
    if (!isWanted()) return;
    now.held = null;
    now.piece.playFrom(from);
    setHeard(true);
    setPhase('playing');
  };
  /** Where the singer is, or was halted, in seconds of the recording. */
  const placeAt = (when: number) => live.current.held ?? live.current.piece?.at(when) ?? span[0];
  const halt = (place = placeAt(performance.now())) => {
    const now = live.current;
    now.turn += 1;
    if (now.piece) now.piece.halt(place);
    else now.held = place;
    setPhase('halted');
  };
  /** From where it was halted. */
  const goOn = () => void sound(live.current.then, placeAt(performance.now()));
  useSpace(TO_THE_SPACE_BAR[phase], halt, goOn);
  /** A finger on the picture. What was to come after the phrase is off then: somebody wants to look at a place in it. */
  const put = (ms: number, isHeld: boolean) => {
    if (phase === 'asking' || phase === 'singing' || phase === 'looking') return;
    live.current.then = rest;
    const place = span[0] + ms / 1000;
    if (isHeld) halt(place);
    else void sound(rest, place);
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
    takeOver(makeWay);
    quiet();
    showPicture();
    setTried(null);
    const now = live.current;
    const { turn } = now;
    if (micState.value !== 'on') {
      setPhase('asking');
      const isOn = await startMic();
      if (!now.isHere || now.turn !== turn) return;
      // (The page says then why it hears nothing.)
      if (!isOn) return rest();
    }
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
        sung: isRoom ? 0 : sungIn(melody) / 1000,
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
                on: nameOfPhrase(id, solo, span),
              }
            : null,
      });
      if (told) feedbackSound(told.isRight);
      rest();
    }, 30);
  };

  const hearMe = () => {
    if (!tried) return;
    if (isReplaying) return stop();
    takeOver(makeWay);
    quiet();
    const { sound: samples, rate } = tried;
    const buffer = new AudioBuffer({ length: Math.max(1, samples.length), sampleRate: rate });
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const playing = playRecorded(buffer, audio().currentTime + 0.05, () => {
      if (live.current.isHere) stop();
    });
    live.current.playing = playing;
    setReplaying(true);
  };

  // ---- the picture ----

  const isMoving = phase === 'playing' || phase === 'singing';
  /** How far the singer will have come at a moment of the page's clock, in ms of the phrase. Null while nobody sings it. */
  const isSounding = phase === 'playing' || phase === 'halted' || phase === 'ready';
  const at = (when: number): number | null =>
    isSounding ? (placeAt(when) - span[0]) * 1000 : null;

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

  const isFarsi = useFarsi();
  const spoken = useSpoken();
  const isResting = phase === 'rest';
  const { told } = tried ?? {};
  const lead = tried?.result && onward(tried.result.correct);
  const slower = SPEEDS.find((one) => one < speed.value);
  // (Nobody looks for tahrir in a song that is no avaz.)
  const leaps = isFarsi ? aboutLeaps(phrase.flips, tried?.result ? tried.flips : null) : null;
  const both = () => void sound(() => void listen());
  /** Brings the singer to where the learner sang. The phrase sounds there at once, and is sung again. */
  const fit = () => {
    comes.next = 'both';
    onMove(moved + told!.fit!);
  };
  // Whoever sang the same tune somewhere else has only this to do. After one long note that was off
  // it is not known what was meant: then it is offered beside another try.
  const isFitting = told?.isElsewhere === true && !lead;
  const [says, onNext]: [Both, () => void] = lead
    ? [lead.says, () => lead.go(tried!.result!)]
    : isFitting
      ? [TO_MY_VOICE, fit]
      : [AGAIN, both];
  const mic = micState.value;
  const isRefused = mic === 'denied' || mic === 'unavailable' || mic === 'error';
  /** It was heard, and now it is the learner's turn. */
  const isToSing = !tried && isResting && hasHeard;
  const hints = [...(isNew ? [ANY_OCTAVE] : []), ...(mic === 'off' ? [ALLOW_IT] : [])];
  const countsKeys =
    !!told && [told.head, ...told.more].some(([, en]) => en.includes(' piano key'));
  const toRead = countsKeys ? [THE_LINE, THE_KEYS] : [THE_LINE];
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
        isHalted={phase === 'halted'}
        onHear={put}
        isYours={!!tried?.answer || phase === 'singing'}
      />
      {isMissing && (
        <div class="note-box bad" data-testid="solo-missing">
          <Lines of={NOT_HERE} />
        </div>
      )}
      {(!tried || isSounding) && (
        <Dock playing={!isResting}>
          <span role="status">
            <Named
              of={isResting ? (hasHeard ? SING_IT : HEAR_IT) : GOES_ON[phase]}
              isSentence={isResting || phase !== 'playing'}
            />
          </span>
          {isResting ? (
            <div class="row">
              <SignButton
                key="turn"
                class="primary big"
                at={button}
                onClick={() => void (hasHeard ? listen() : sound(rest))}
                sign="play"
                says={spoken(LISTEN)}
                words={hasHeard && <Named of={['حالا تو بخون', 'Now you sing']} />}
                data-testid={hasHeard ? 'only-sing' : 'only-hear'}
              />
              {hasHeard ? (
                <SignButton
                  onClick={() => void sound(rest)}
                  sign="play"
                  says={spoken(['دوباره گوش کن', 'Listen again'])}
                  data-testid="only-hear"
                />
              ) : (
                doneOn(id, solo, k) && (
                  <button type="button" onClick={() => void listen()} data-testid="only-sing">
                    <Named of={['از حفظ بخون', 'Sing it from memory']} />
                  </button>
                )
              )}
            </div>
          ) : (
            <div class="row">
              {phase === 'singing' && (
                <button
                  key="done"
                  type="button"
                  class="primary"
                  onClick={judge}
                  data-testid="sung-it"
                >
                  <Named of={FINISHED} />
                </button>
              )}
              {phase === 'playing' && (
                <SignButton
                  key="turn"
                  onClick={() => halt()}
                  sign="pause"
                  says={spoken(HALT)}
                  data-testid="halt-solo"
                />
              )}
              {phase === 'halted' && (
                <SignButton
                  key="turn"
                  class="primary"
                  onClick={goOn}
                  sign="play"
                  says={spoken(GO_ON)}
                  data-testid="go-on-solo"
                />
              )}
              <SignButton
                key="stop"
                class="quiet"
                onClick={stop}
                sign="stop"
                says={spoken(STOP)}
                words={phase === 'singing' && <Named of={LEAVE_IT} />}
                data-testid="stop-solo"
              />
            </div>
          )}
        </Dock>
      )}
      {!tried && isResting && isRefused && (
        <div class="note-box bad left" data-testid="mic-refused">
          <Lines of={micTrouble(mic)} />
        </div>
      )}
      {tried && (
        <>
          {tried.result && told ? (
            <Outcome
              key={tried.result.ms}
              result={tried.result}
              auto={false}
              isPlaced
              isCount={told.isElsewhere}
              label={<Named of={says} />}
              onNext={onNext}
            >
              <div data-testid="solo-said">
                {isFarsi && (
                  <p class="fa">
                    <strong>{told.head[0]}</strong> {told.more.map(([fa]) => fa).join(' ')}
                  </p>
                )}
                <p class="en" lang="en" dir="ltr">
                  <strong>{told.head[1]}</strong> {told.more.map(([, en]) => en).join(' ')}
                </p>
              </div>
            </Outcome>
          ) : (
            <div class="note-box" data-testid="solo-said">
              <Lines
                of={
                  tried.sung >= SOMETHING
                    ? tooShort(tried.sung, sungIn(phrase.melody) / 1000)
                    : [
                        'صدات خوب نیومد. یه کم بلندتر بخون، یا نزدیک‌تر بشین به میکروفن.',
                        'Your voice could not be heard well. Sing a little louder, or sit nearer to the microphone.',
                      ]
                }
              />
            </div>
          )}
          <div class="row">
            {(says !== AGAIN || !tried.result) && (
              <button
                type="button"
                class={tried.result ? '' : 'primary'}
                onClick={both}
                data-testid="again-solo"
              >
                <Named of={AGAIN} />
              </button>
            )}
            {told && told.fit !== null && !isFitting && (
              <button type="button" onClick={fit} data-testid="move-solo">
                <Named of={TO_MY_VOICE} />
              </button>
            )}
            {told && !told.isRight && told.fit === null && slower && (
              <button
                type="button"
                onClick={() => {
                  speed.value = slower;
                  both();
                }}
                data-testid="slower-solo"
              >
                <Named of={['آهسته‌تر گوش کن', 'Listen to it slower']} />
              </button>
            )}
            <PlayButton
              isOn={isReplaying}
              onClick={() => {
                showPicture();
                hearMe();
              }}
              stops={spoken(STOP)}
              goesOn={spoken(GO_ON)}
              words={<Named of={['صدای خودت رو گوش کن', 'Listen to yourself']} />}
              data-testid="hear-self"
            />
            {told && !told.isRight && onSkip && (
              <button type="button" class="quiet" onClick={onSkip} data-testid="skip-solo">
                <Named of={['فعلا برو جمله بعدی', 'On to the next one for now']} />
              </button>
            )}
          </div>
        </>
      )}
      {isNew && !isToSing && <Lines class="small muted" of={oneAfterAnother(toRead)} />}
      {isToSing && hints.length > 0 && <Lines class="small muted" of={oneAfterAnother(hints)} />}
      {leaps && (
        <div class="left" data-testid="about-flips">
          <Lines of={leaps} />
        </div>
      )}
      <Fold
        name="phrase-easier"
        class="fold easier"
        open={speed.value !== 1 || drone.isOn || moved !== 0}
      >
        <summary data-testid="too-hard">
          <Named of={['سخته؟', 'Too hard?']} />
        </summary>
        <h4>
          <Named of={['آهسته‌تر گوش کن', 'Listen to it slower']} />
        </h4>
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
        </div>
        <h4>
          <Named of={['نت اصلی رو گم نکن', 'Do not lose the home note']} />
        </h4>
        <Lines
          of={[
            'یه ویولن‌سل روی نت اصلی می‌مونه، همون نتی که خواننده آخرش بهش برمی‌گرده.',
            'A cello stays on the home note, the one to which the singer comes back in the end.',
          ]}
        />
        <div class="row">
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
                  ? ['صدای ویولن‌سل داره دانلود می‌شه…', 'Downloading the sound of a cello…']
                  : ['نت اصلی زیر صدا', 'The home note underneath']
              }
            />
          </button>
        </div>
        {drone.isOn && live.current.isPrivate === false && (
          <Lines
            of={[
              'وقتی می‌خونی این نت قطع می‌شه، چون میکروفن اون رو هم می‌شنوه. اگه هدفون بذاری، می‌مونه.',
              'While you sing this note stops, because the microphone would hear it too. With headphones on it stays.',
            ]}
          />
        )}
        {props.children}
      </Fold>
    </div>
  );
}
