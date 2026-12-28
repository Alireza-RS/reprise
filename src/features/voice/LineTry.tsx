// One line of a song, sung or said in one of the five ways: what is asked for,
// the picture of it, and what a try came to.

import { signal, useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { prefs, saveTiming } from '../../app/state';
import {
  audio,
  audioReady,
  audioTimeOf,
  feedbackSound,
  playNote,
  playRecorded,
  playSequence,
  type Playing,
} from '../../audio/engine';
import { micSampleRate, onMicFrame } from '../../audio/mic';
import { stage } from '../../audio/stage';
import { TO_PRACTISE_ON } from '../../content/tunes';
import { Outcome } from '../../drills/common';
import type { DrillResult } from '../../drills/types';
import { tempoOf } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { calKind } from '../../engine/time/calibrate';
import { markedTempo, tempoLadder } from '../../engine/time/tempo';
import { lineInTime, nameOfLine, syllablesOf, type SungLine } from '../../engine/voice/lines';
import {
  carried,
  homeOf,
  LIBERTIES,
  onTime,
  phraseOf,
  takenBy,
  verdictOn,
  type Due,
  type Way,
} from '../../engine/voice/phrasing';
import type { VoicePoint } from '../../engine/voice/line';
import type { VoiceRange } from '../../engine/voice/range';
import { dueOnTaps, FEWEST_TAPS, pulseOf } from '../../engine/voice/tapped';
import { taps, type TapEvent } from '../../input/hub';
import { Dock } from '../../ui/Dock';
import { Fold } from '../../ui/Fold';
import { PlayButton, SignButton } from '../../ui/Sign';
import { TapPad } from '../../ui/TapPad';
import { BeatLights, RunStatus, TempoRow, lightsOf } from '../time/parts';
import { useTimedRun } from '../time/run';
import { bandBehind, heardAs, notesOf, playBehind, playClicks } from './band';
import { VoiceGraph } from './Graph';
import { isOwn, useHearing } from './hearing';
import { hearsItself } from './itself';
import { KeyRow, useSungKey } from './key';
import { LinePicture, type Loud, type Thread } from './LinePicture';
import {
  asked,
  calledAt,
  HOW_FREE,
  offBy,
  told,
  WITH_A_RECORD,
  type Told,
  type With,
} from './lineWords';
import { Listening } from './listening';
import { useResultInView } from './parts';
import { noteWords } from './passage';

/** Who keeps the time, where somebody does: as chosen last. */
const partner = signal<With>('band');

/** The first note is given for no longer than this, and it is over so long before the line begins, in seconds. */
const GIVEN = { most: 1.6, before: 0.6 };
/** A voice so many decibels under the loudest is drawn as nothing. */
const DEPTH = 30;
/** Every so many of the moments at which the loudness was measured one is drawn. */
const DRAWN = 4;
/** Where nobody taps any more for so many beats, the record is over, or the line is. */
const SILENT_BEATS = 3;
/** Nobody taps for longer than this, in ms. */
const LONGEST = 120_000;
/** A measured delay is kept for other times from so many clicks on. */
const SURE_CLICKS = 4;

/** What is known of a try once it is over. Its times are in ms from the bar line that the line is counted from. */
interface Tried extends Told {
  result: DrillResult | null;
  shift: number;
  /** Whether the delay of the microphone was known. */
  isTimed: boolean;
  /** Beats a minute of the record, by the taps. */
  record?: number;
  points: readonly VoicePoint[];
  hill: readonly Loud[];
  /** The sound of it, where in that the line is counted from, and the beats that are not in it. */
  sound: { samples: Float32Array; rate: number; zero: number };
  beats: readonly { ms: number; isFirst: boolean }[];
  /** From its own time into that of the picture. */
  toPicture: (ms: number) => number;
}

/** How loud a voice was, as the hill in the picture: `at` tells where its moments stand there. */
function hillOf(openness: Listening['openness'], at: (ms: number) => number): Loud[] {
  let most = 0.01;
  for (const { level } of openness) most = Math.max(most, level);
  const out: Loud[] = [];
  for (let i = 0; i + DRAWN <= openness.length; i += DRAWN) {
    let level = 0;
    for (let k = i; k < i + DRAWN; k += 1) level = Math.max(level, openness[k]!.level);
    const loud = 1 + (20 * Math.log10(Math.max(level / most, 1e-6))) / DEPTH;
    out.push({ at: at(openness[i + DRAWN / 2]!.ms) / 1000, loud: Math.max(0, loud) });
  }
  return out;
}

/** The notes of a line where they were sung, and the voice across them. */
function NotesPicture({ tried }: { tried: Tried }) {
  const { points, notes, line, beatMs } = tried;
  const { sung, asked: where } = tried.phrase;
  const from = where[0]!.ms;
  const bars = notes.map((note, i) => ({
    ...note,
    ms: where[i]!.ms - from,
    lengthMs: where[i]!.lengthMs,
  }));
  const voice = useMemo(() => points.map((point) => ({ ...point, ms: point.ms - from })), [points]);
  const heights = bars.map(({ midi }) => midi);
  return (
    <VoiceGraph
      label={`Your voice across the notes of ${line.words ? `“${line.words}”` : 'this line'}`}
      bars={bars}
      beatMs={beatMs}
      low={Math.min(...heights)}
      high={Math.max(...heights)}
      points={() => voice}
      now={() => null}
      isRunning={false}
      marks={sung!.notes.map((note, i) => ({
        outcome: note.outcome,
        title: noteWords(bars[i]!, note),
      }))}
    />
  );
}

export function LineTry(props: {
  song: Song;
  line: SungLine;
  way: Way;
  range: VoiceRange | null;
  chosen: number | null;
  /** The speed, which is kept from one line to the next. */
  bpm: number;
  onTempo: (bpm: number) => void;
  /** What leads on from a try, by whether it went well. Null where another try does. */
  onward: (isRight: boolean) => { says: string; go: (result: DrillResult) => void } | null;
}) {
  const { song, line, way, range, chosen, bpm, onTempo, onward } = props;
  const { score } = song;
  const target = markedTempo(tempoOf(score, line.fromBar, line.toBar));
  const ladder = useMemo(() => tempoLadder(target), [target]);
  const timed = useMemo(() => lineInTime(score, line, bpm), [score, line, bpm]);
  const { timeline, due } = timed;
  const { beatMs } = timeline;
  const all = useMemo(() => syllablesOf(score).flatMap((one) => one.notes), [score]);
  const at = useSungKey(song, all, range, chosen);
  const { shift } = at;
  const notes = useMemo(() => notesOf(score, line, timed, shift), [score, line, timed, shift]);
  const band = useMemo(() => bandBehind(song, timed, shift), [song, timed, shift]);

  /** Whether somebody keeps the time from the first word to the last, and who. */
  const isFollowed = way === 'band' || way === 'late';
  const mayHave: With[] = [
    ...(band.hasOthers ? (['band'] as const) : []),
    'click',
    // (The song that was written for this has no record.)
    ...(song.id === TO_PRACTISE_ON ? [] : (['record'] as const)),
  ];
  const others = isFollowed ? (mayHave.find((one) => one === partner.value) ?? mayHave[0]!) : null;
  const isBesideBand = others === 'band';
  const isSaid = way === 'say';

  const [busy, setBusy] = useState<'fetching' | 'checking' | null>(null);
  const [trouble, setTrouble] = useState<'itself' | 'taps' | null>(null);
  const [tapped, setTapped] = useState<number | null>(null);
  const [tried, setTried] = useState<Tried | null>(null);
  /** Which way of being free is shown, and how each syllable goes in it. */
  const [shown, setShown] = useState<{ of: number; moved: (ms: number) => number } | null>(null);
  const [isReplaying, setReplaying] = useState(false);
  const startedAt = useRef(performance.now());
  const button = useRef<HTMLButtonElement>(null);
  /** What sounds, and what is listened to: it lasts longer than a drawing of the page. */
  const live = useRef({
    isHere: true,
    playing: [] as { stop: () => void }[],
    heard: null as Listening | null,
    origin: 0,
    /** Headphones have been found on. */
    isPrivate: false,
    taps: [] as TapEvent[],
    timer: 0,
    replay: null as (Playing & { from: number }) | null,
  });
  /** How far the picture has come, in its seconds, and that there is more to draw. */
  const position = useSignal<number | null>(null);
  const grown = useSignal(0);

  const quiet = () => {
    const now = live.current;
    now.replay?.stop();
    now.replay = null;
    for (const one of now.playing) one.stop();
    now.playing = [];
    window.clearTimeout(now.timer);
  };
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    return () => {
      live.current.isHere = false;
      quiet();
    };
  }, []);

  /** The delay of the microphone as it was last measured on this device. */
  const stored = prefs.value.timing.mic?.offset;
  const hearing = useHearing(() => undefined, { besideApp: isBesideBand });
  const latest = useRef({ isBesideBand });
  latest.current = { isBesideBand };
  useLayoutEffect(
    () =>
      onMicFrame(({ samples, audioTime }) =>
        live.current.heard?.hear(
          samples,
          audioTime * 1000,
          !latest.current.isBesideBand && isOwn(audioTime),
        ),
      ),
    [],
  );

  // ---- what plays ----

  const countIn = (timeline.countInBeats * beatMs) / 1000;
  /** Whether the click goes on after it. */
  const clicksOn = isSaid || way === 'breath' || others === 'click';
  /** Has the others play, from the count-in on. `origin`: when the line's bar line is heard. */
  const play = (origin: number) =>
    live.current.playing.push(playBehind(band, origin, countIn, timeline.lengthMs / 1000));

  // ---- a try ----

  /** Looks at what was heard. `lineAt` turns the sound card's ms into those of the line. */
  const judge = (
    listening: Listening,
    lineAt: (audioMs: number) => number,
    when: { due: readonly Due[]; beatMs: number; isTimed: boolean; record?: number },
    beats: Tried['beats'],
  ) => {
    const goesTo = carried(due.map(({ ms }, i) => ({ ms, to: when.due[i]!.ms })));
    const openness = listening.openness.map(({ ms, level }) => ({ ms: lineAt(ms), level }));
    const points = isSaid
      ? []
      : hearing.whole().map((p) => ({ ...p, ms: lineAt(audioTimeOf(p.ms) * 1000) }));
    const voice = isSaid
      ? undefined
      : {
          points,
          notes: notes.map((note) => {
            const from = goesTo(note.ms);
            return { ...note, ms: from, lengthMs: goesTo(note.ms + note.lengthMs) - from };
          }),
          firsts: timed.firsts,
        };
    const phrase = phraseOf(when.due, openness, voice);
    const { sung } = phrase;
    const verdict = verdictOn({ way, phrase, ...when, hasBand: isBesideBand });
    const back = carried(when.due.map(({ ms }, i) => ({ ms, to: due[i]!.ms })));
    const toPicture = (ms: number) => back(ms - verdict.base);
    const { samples, from } = listening.sound();
    const free = onTime(when.beatMs);
    const missed = sung
      ? { wrong: sung.total - sung.right, total: sung.total }
      : {
          wrong: phrase.syllables.filter(
            ({ late }) => late === null || Math.abs(late - verdict.base) > free,
          ).length,
          total: due.length,
        };
    const isHeard = verdict.said !== 'unheard';
    setTried({
      way,
      line,
      due: when.due,
      beatMs: when.beatMs,
      verdict,
      phrase,
      notes,
      with: others,
      shift,
      isTimed: when.isTimed,
      ...(when.record ? { record: when.record } : {}),
      points,
      hill: hillOf(openness, toPicture),
      sound: { samples, rate: listening.sampleRate, zero: -lineAt(from) },
      beats,
      toPicture,
      result: isHeard
        ? {
            correct: verdict.correct,
            grade: verdict.isClean ? 3 : verdict.correct ? 2 : 1,
            ms: performance.now() - startedAt.current,
            source: 'mic',
            ...missed,
            ...(way === 'breath' ? { level: Math.round(10 * phrase.onOneBreath) / 10 } : {}),
            on: nameOfLine(song.id, line),
          }
        : null,
    });
    grown.value += 1;
    if (isHeard) feedbackSound(verdict.correct);
  };

  const run = useTimedRun({
    accept: 'voice',
    onDone: ({ origin }) => {
      const listening = live.current.heard;
      live.current.heard = null;
      if (!listening) return;
      const { countInBeats, beatsPerBar, beats } = timeline;
      const counted = Array.from(
        { length: countInBeats },
        (_, i) => origin * 1000 + (i - countInBeats) * beatMs,
      );
      // The clicks that count it in come back through the microphone, unless there are headphones on.
      const found = listening.delayOf(counted);
      if (found && found.n >= SURE_CLICKS && stored === undefined)
        void saveTiming('mic', {
          offset: found.delay,
          spread: found.spread,
          n: found.n,
          how: 'loopback',
        });
      const late = found?.delay ?? stored;
      judge(
        listening,
        (audioMs) => audioMs - origin * 1000 - (late ?? 0),
        { due, beatMs, isTimed: late !== undefined },
        // (What the microphone heard of the click is in the recording already.)
        found && clicksOn
          ? []
          : Array.from({ length: beats }, (_, i) => ({
              ms: i * beatMs,
              isFirst: i % beatsPerBar === 0,
            })),
      );
    },
  });
  const isActive = run.phase === 'count' || run.phase === 'play';

  const begin = () => {
    quiet();
    setTrouble(null);
    setTried(null);
    setShown(null);
    setReplaying(false);
    hearing.clear();
    live.current.heard = new Listening(micSampleRate());
    grown.value += 1;
  };

  /** Everything that the band plays on is there, or it could not be had. */
  const gather = async () => {
    void audioReady();
    setBusy('fetching');
    await band.fetch();
    if (live.current.isHere) setBusy(null);
    return live.current.isHere;
  };

  const sing = async () => {
    if (busy || isActive) return;
    if (others === 'record') return listen();
    if (isBesideBand) {
      if (!(await gather())) return;
      if (!live.current.isPrivate) {
        setBusy('checking');
        const isItself = await hearsItself(notes[0]!.midi);
        if (!live.current.isHere) return;
        setBusy(null);
        if (isItself) return setTrouble('itself');
        live.current.isPrivate = true;
      }
    }
    begin();
    void run.start(timeline, {
      clickThrough: clicksOn,
      sound: (origin) => {
        live.current.origin = origin;
        const first = notes[0]!;
        const room = countIn + first.ms / 1000 - GIVEN.before;
        if (!isSaid)
          playNote(first.midi, {
            when: origin - countIn,
            dur: Math.min(GIVEN.most, room),
            voice: 'hum',
            gain: 0.3,
          });
        if (isBesideBand) play(origin);
      },
    });
  };

  const stop = () => {
    quiet();
    live.current.heard = null;
    setTapped(null);
    setShown(null);
    setReplaying(false);
    run.stop();
  };

  // ---- with a record that the app cannot hear ----

  const listen = () => {
    begin();
    void audioReady();
    live.current.taps = [];
    live.current.timer = window.setTimeout(done, LONGEST);
    setTapped(0);
  };
  const done = () => {
    const { heard: listening, taps: marks } = live.current;
    window.clearTimeout(live.current.timer);
    live.current.heard = null;
    setTapped(null);
    // (Somebody's taps are as early or late as they always are.)
    const usual = ({ source }: TapEvent) => prefs.value.timing[calKind(source)]?.offset;
    const first = marks[0];
    if (!listening || !first) return;
    const zero = audioTimeOf(first.t) * 1000;
    const pulse = pulseOf(marks.map((tap) => audioTimeOf(tap.t) * 1000 - zero - (usual(tap) ?? 0)));
    if (!pulse) return setTrouble('taps');
    const lineAt = (audioMs: number) => audioMs - zero - (stored ?? 0);
    const found = dueOnTaps(
      pulse,
      {
        syllables: due.map(({ ms, lengthMs }) => ({ beat: ms / beatMs, beats: lengthMs / beatMs })),
        beatsPerBar: timeline.beatsPerBar,
        bpm,
      },
      listening.openness.map(({ ms, level }) => ({ ms: lineAt(ms), level })),
    );
    if (!found) return setTrouble('taps');
    judge(
      listening,
      lineAt,
      {
        ...found,
        isTimed: stored !== undefined && usual(first) !== undefined,
        record: Math.round(60_000 / found.beatMs),
      },
      Array.from({ length: pulse.beats + 1 }, (_, i) => ({ ms: pulse.at(i), isFirst: false })),
    );
  };
  const over = useRef(done);
  over.current = done;
  useEffect(() => {
    if (tapped === null) return;
    return taps.subscribe((tap) => {
      const now = live.current;
      now.taps.push(tap);
      setTapped(now.taps.length);
      const pace = pulseOf(now.taps.map(({ t }) => t))?.beatMs ?? beatMs;
      window.clearTimeout(now.timer);
      now.timer = window.setTimeout(() => over.current(), Math.max(2000, SILENT_BEATS * pace));
    });
  }, [tapped === null]);

  // ---- what is heard before and after ----

  const hear = async () => {
    if (busy || isActive) return;
    if (!isSaid && !(await gather())) return;
    begin();
    live.current.heard = null;
    const of = ((shown?.of ?? -1) + 1) % LIBERTIES.length;
    const moved = way === 'late' ? takenBy(LIBERTIES[of]!, due, beatMs) : undefined;
    if (moved) setShown({ of, moved });
    void run.start(timeline, {
      demo: true,
      clickThrough: isSaid || !band.hasOthers,
      sound: (origin) => {
        live.current.playing.push(
          playSequence(heardAs(notes, moved), { startAt: origin, target: stage() }),
        );
        if (!isSaid) play(origin);
      },
    });
  };

  const hearMe = () => {
    if (!tried) return;
    if (isReplaying) return stop();
    quiet();
    const { samples, rate, zero } = tried.sound;
    // From two beats before the line on: a record may have run for a while by then.
    const from = Math.max(-zero, tried.due[0]!.ms + tried.verdict.base - 2 * tried.beatMs);
    const cut = samples.subarray(Math.round(((from + zero) / 1000) * rate));
    const buffer = audio().createBuffer(1, Math.max(1, cut.length), rate);
    buffer.getChannelData(0).set(cut);
    const start = audio().currentTime + 0.15;
    live.current.replay = {
      ...playRecorded(buffer, start, () => {
        if (live.current.isHere) stop();
      }),
      from,
    };
    // What was heard in the headphones is not in the recording.
    const origin = start - (from - tried.verdict.base) / 1000;
    if (tried.with === 'band') play(origin);
    else {
      const later = tried.beats.filter(({ ms }) => ms > from);
      if (later.length > 0) live.current.playing.push(playClicks(origin, later));
    }
    setReplaying(true);
  };

  // ---- the picture ----

  /** Without a click the picture gives no beat away either. */
  const isBlind = way === 'alone' && !run.demo;
  const isMoving = isActive || isReplaying;
  useLayoutEffect(() => {
    if (!isMoving) return;
    const view = viewWindow();
    let frame = 0;
    const step = () => {
      const { replay } = live.current;
      const moment = replay ? replay.position() + replay.from : run.position();
      position.value =
        moment === null || (isBlind && !replay)
          ? null
          : (replay && tried ? tried.toPicture(moment) : moment) / 1000;
      if (!replay) grown.value += 1;
      frame = view.requestAnimationFrame(step);
    };
    frame = view.requestAnimationFrame(step);
    return () => {
      view.cancelAnimationFrame(frame);
      position.value = null;
    };
  }, [isMoving, isBlind, tried]);

  const hill = (): readonly Loud[] => {
    if (tried) return tried.hill;
    const { heard, origin } = live.current;
    return heard && isActive
      ? hillOf(heard.openness, (ms) => ms - origin * 1000 - (stored ?? 0))
      : [];
  };
  const threads = useMemo((): Thread[] => {
    if (tried) {
      const { phrase, verdict, toPicture } = tried;
      const free = onTime(tried.beatMs);
      return phrase.syllables.map(({ ms, late }, i) => {
        const from = due[i]!.ms / 1000;
        const it = calledAt(line, i);
        if (ms === null || late === null) return { from, to: null, title: `${it}: not heard` };
        const off = late - verdict.base;
        return {
          from,
          to: toPicture(ms) / 1000,
          title: `${it}: ${Math.abs(off) < 10 ? 'on its moment' : offBy(off)}`,
          ...(Math.abs(off) > free ? { off } : {}),
        };
      });
    }
    if (!shown) return [];
    return due.map(({ ms }, i) => {
      const to = shown.moved(ms);
      return { from: ms / 1000, to: to / 1000, title: `${calledAt(line, i)}: ${offBy(to - ms)}` };
    });
  }, [tried, shown, due]);

  const { drill, showPicture } = useResultInView(!!tried);
  const home = homeOf(due);
  const isReady = !isActive && tapped === null;
  const says = tried && told(tried);
  const lead = tried?.result && onward(tried.result.correct);
  const sings = isSaid ? 'Say it' : 'Sing';
  const graph = tried?.phrase.sung;
  return (
    <div
      class="drill line-try"
      ref={drill}
      data-testid="line-try"
      data-way={way}
      data-phase={tapped === null ? run.phase : 'tapping'}
      data-demo={run.demo ? 'yes' : 'no'}
      data-shift={shift}
      data-with={others ?? ''}
      data-said={tried?.verdict.said ?? ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">{asked(way, line, home, others)}</p>
      {isFollowed && !tried && isReady && (
        <div class="row" role="group" aria-label="Who keeps the time">
          {mayHave.map((one) => (
            <button
              type="button"
              class={`chip${one === others ? ' on' : ''}`}
              aria-pressed={one === others}
              onClick={() => {
                partner.value = one;
                setTrouble(null);
              }}
              data-testid={`with-${one}`}
            >
              {one === 'band' ? 'The band' : one === 'click' ? 'The click' : 'A record'}
            </button>
          ))}
        </div>
      )}
      {others === 'record' && !tried && <p class="small left">{WITH_A_RECORD}</p>}
      <LinePicture
        picture={timed.picture}
        at={position}
        hill={hill}
        grown={grown}
        threads={threads}
        breaths={
          tried?.phrase.breaths
            .filter(({ isWritten }) => !isWritten)
            .map(({ ms }) => tried.toPicture(ms) / 1000) ?? []
        }
        isSaid={isSaid}
      />
      {shown && (
        <p class="small muted">{HOW_FREE[LIBERTIES[shown.of]!.name](calledAt(line, home))}</p>
      )}
      {trouble === 'itself' && (
        <p class="note-box bad left" data-testid="hears-itself">
          The microphone hears the band, and could not tell it from you. Put headphones on, or sing
          with the click this time.
        </p>
      )}
      {trouble === 'taps' && (
        <p class="note-box bad left" data-testid="no-beat">
          From these taps the app could not tell where the beat was. It takes at least {FEWEST_TAPS}{' '}
          of them, one for every beat, and they have to go on while you sing.
        </p>
      )}
      {!tried && (
        <Dock playing={isActive || tapped !== null}>
          {tapped !== null ? (
            <>
              <p class="small" role="status">
                {tapped === 0
                  ? 'The app listens. Tap on the next “one”, and go on with every beat.'
                  : `${tapped} beats so far. When the line is over, just stop.`}
              </p>
              <TapPad label="Tap the beat" />
              <div class="row">
                <button type="button" class="quiet" onClick={done} data-testid="taps-done">
                  Done
                </button>
              </div>
            </>
          ) : isActive ? (
            <div class="row">
              <BeatLights
                {...lightsOf(timeline)}
                beat={isBlind && run.phase === 'play' ? null : run.beat}
                phase={run.phase}
              />
              <RunStatus demo={run.demo} phase={run.phase} doing={isSaid ? 'Speak' : 'Sing'} />
              <SignButton
                class="quiet"
                onClick={stop}
                sign="stop"
                says="Stop"
                data-testid="stop-run"
              />
            </div>
          ) : (
            <div class="row">
              <button
                type="button"
                class="primary big"
                ref={button}
                disabled={!!busy}
                onClick={() => void sing()}
                data-testid="start-run"
              >
                {busy === 'fetching'
                  ? 'Fetching the instruments…'
                  : busy === 'checking'
                    ? 'Checking the headphones…'
                    : others === 'record'
                      ? 'Listen to me'
                      : sings}
              </button>
              <SignButton
                disabled={!!busy}
                onClick={() => void hear()}
                sign="play"
                says="Hear it"
                words={way === 'late' && (shown ? 'Another way' : 'Hear how it could go')}
                data-testid="hear-run"
              />
            </div>
          )}
        </Dock>
      )}
      {tried && says && (
        <>
          {tried.result ? (
            <Outcome
              key={tried.result.ms}
              result={tried.result}
              auto={false}
              isPlaced
              label={lead?.says ?? 'Again'}
              onNext={() => (lead ? lead.go(tried.result!) : void sing())}
            >
              <p data-testid="line-said">
                <strong>{says.head}</strong> {says.more}
              </p>
            </Outcome>
          ) : (
            <p class="note-box left" data-testid="line-said">
              <strong>{says.head}</strong> {says.more}
            </p>
          )}
          <div class="row">
            {(lead || !tried.result) && (
              <button type="button" onClick={() => void sing()} data-testid="again-line">
                Again
              </button>
            )}
            <PlayButton
              isOn={isReplaying}
              words="Hear yourself"
              onClick={() => {
                showPicture();
                hearMe();
              }}
              data-testid="hear-self"
            />
            {tried.verdict.said === 'other-key' && (
              <button
                type="button"
                disabled={shift !== tried.shift}
                onClick={() => at.moveTo(tried.shift + graph!.moved)}
                data-testid="move-to-me"
              >
                {shift === tried.shift ? 'Move the band to where I sang it' : 'They have moved'}
              </button>
            )}
          </div>
          {tried.record && (
            <p class="small muted">
              By your taps the record runs at {tried.record} beats a minute.
            </p>
          )}
          {!tried.isTimed && tried.result && (
            <p class="small muted" data-testid="untimed">
              How late your microphone is, the app does not know yet. So it measured from the middle
              of the line. It finds that out by itself when you sing without headphones while it
              clicks.
            </p>
          )}
          {graph && tried.result && (
            <Fold name="line-notes" class="fold" open={tried.verdict.said === 'pitch'}>
              <summary>Your notes</summary>
              <NotesPicture tried={tried} />
            </Fold>
          )}
        </>
      )}
      {isReady && !tried && (
        <Fold name="line-easier" class="fold">
          <summary>Slower, or in another key</summary>
          <TempoRow
            ladder={ladder}
            bpm={bpm}
            target={target}
            best={0}
            disabled={!!busy}
            onPick={onTempo}
          />
          {!isSaid && <KeyRow song={song} at={at} />}
        </Fold>
      )}
    </div>
  );
}
