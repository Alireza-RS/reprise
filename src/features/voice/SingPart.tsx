// A few bars of a song, sung in time: in a key that fits the voice, with the
// notes drawn as bars and the voice as a line across them while it sounds.
// Afterwards every note is marked, and the one thing behind the slips is said.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dayPhrase } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { catalog, learner, prefs, putDoc } from '../../app/state';
import {
  audio,
  audioTimeOf,
  feedbackSound,
  perfTimeOf,
  playNote,
  playSequence,
  type Sequence,
} from '../../audio/engine';
import { micSampleRate, onMicFrame } from '../../audio/mic';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { readAbc, writeSheet } from '../../engine/score/abc';
import { excerpt } from '../../engine/score/excerpt';
import { parseScore } from '../../engine/score/score';
import { transposed } from '../../engine/score/transpose';
import type { Song } from '../../engine/songs/library';
import { atTarget, clampTempo, nextTempo, tempoLadder } from '../../engine/time/tempo';
import { barStarts, passageTimeline } from '../../engine/time/timeline';
import { VoiceEar } from '../../engine/voice/ear';
import { sungFindings, type SungFinding } from '../../engine/voice/findings';
import { fitTune, movedBy } from '../../engine/voice/fit';
import type { VoicePoint } from '../../engine/voice/line';
import type { VoiceRange } from '../../engine/voice/range';
import { judgeSung, type Sung } from '../../engine/voice/sung';
import { Dock } from '../../ui/Dock';
import { Notation } from '../../ui/Notation';
import { BeatLights, countInWords, RunStatus, TempoRow } from '../time/parts';
import { useCurrentOnset, useTimedRun, type RunOutcome } from '../time/run';
import { WithRange } from './Exercise';
import { Finding, OtherFindings } from './findingWords';
import { VoiceGraph, type Bar, type Mark } from './Graph';
import { useHearing } from './hearing';
import { useResultInView } from './parts';
import { askedIn, noteWords, resultOf, whereWords } from './passage';
import { useRecording } from './TakeList';
import {
  allTakes,
  isWorthKeeping,
  keepTake,
  noteDown,
  startTake,
  thinned,
  type Take,
  type Taking,
} from './takes';
import { Unhurt } from './Unhurt';
import { awayWords } from './words';

/** Where a song is sung, as the learner has it: semitones from where it is written. */
const KEY_DOC = 'sing-key';
interface KeyChoice {
  shift: number;
}

/** How loud the tune is played along with the singer. */
const ALONG = 0.22;
/** How long before the first beat the recording begins, in ms. */
const RUN_UP = 700;

/** The length of the first note as it is given during the count-in: two beats, and never longer than this, in seconds. */
const GIVEN = 1.6;

/**
 * Whether the microphone hears what the app plays. A short note is sounded and
 * looked for. While it does, the tune may not be played along: the app would
 * hear itself and take that for good singing.
 */
function hearsItself(midi: number): Promise<boolean> {
  const ear = new VoiceEar(micSampleRate());
  const from = audio().currentTime + 0.3;
  const until = playNote(midi, { when: from, dur: 0.4, voice: 'hum', gain: ALONG });
  let [before, during] = [0, 0];
  return new Promise((tell) => {
    const end = (answer: boolean) => {
      stop();
      window.clearTimeout(patience);
      tell(answer);
    };
    const stop = onMicFrame(({ samples, t, audioTime }) => {
      const isThere = ear.hear(samples, t).fits.some((fit) => Math.abs(fit.midi - midi) < 0.4);
      if (audioTime < from) before += Number(isThere);
      else if (audioTime < until + 0.4) during += Number(isThere);
      else end(before < 3 && during >= 12);
    });
    const patience = window.setTimeout(() => end(false), 3000);
  });
}

/** The tune on the staff, in the key it is sung in, as near as can be to where it is written. */
function OnTheStaff(props: { song: Song; fromBar: number; toBar: number; shift: number }) {
  const { song, fromBar, toBar, shift } = props;
  // Whole octaves are left where they are: a deep voice reads the same notes and sings them lower.
  const written = ((((shift + 6) % 12) + 12) % 12) - 6;
  const octaves = (shift - written) / 12;
  const cut = useMemo(() => {
    const score =
      written === 0
        ? song.score
        : parseScore(writeSheet(transposed(readAbc(song.abc), written)).abc);
    return excerpt(score, fromBar, toBar, { alone: true });
  }, [song, fromBar, toBar, written]);
  return (
    <div data-testid="sing-staff" data-written={written}>
      <Notation abc={cut.abc} label={`The notes of this part of ${song.title}`} />
      {octaves !== 0 && (
        <p class="small muted">
          You sing it {Math.abs(octaves) === 1 ? 'an octave' : `${Math.abs(octaves)} octaves`}{' '}
          {octaves < 0 ? 'lower' : 'higher'} than it is written here. That is usual: the names of
          the notes are the same.
        </p>
      )}
    </div>
  );
}

interface Sang {
  sung: Sung;
  line: VoicePoint[];
  findings: SungFinding[];
  bars: Bar[];
  /** Where the tune was when it was sung. */
  shift: number;
  result: DrillResult;
  bpm: number;
  marks: Mark[];
}

function Passage(props: DrillProps & { song: Song; range: VoiceRange; chosen: KeyChoice | null }) {
  const { def, fresh, onDone, song, range, chosen } = props;
  const fromBar = def.params.fromBar as number;
  const toBar = def.params.toBar as number;
  const { score } = song;
  const target = clampTempo(score.tempoBpm);
  const ladder = useMemo(() => tempoLadder(target), [target]);
  const state = learner().get(def.id);
  const best = state?.level ?? 0;
  const [bpm, setBpm] = useState(() => nextTempo(best, target, state?.missesInARow ?? 0));

  // The whole song is moved, and not this part by itself: the parts have to fit together again.
  const whole = useMemo(
    () => score.melody.map((n) => ({ midi: Math.round(n.midi), length: n.durTicks })),
    [score],
  );
  const fitting = useMemo(() => fitTune(whole, score.signature, range), [whole, range]);
  const [shift, setShift] = useState(chosen?.shift ?? fitting.shift);
  const place = movedBy(whole, range, shift);
  const moveTo = (next: number) => {
    setShift(next);
    void putDoc<KeyChoice>(KEY_DOC, song.id, { shift: next });
  };

  const timeline = useMemo(
    () => passageTimeline(score, fromBar, toBar, bpm),
    [score, fromBar, toBar, bpm],
  );
  const bars = useMemo(() => askedIn(score, timeline, shift), [score, timeline, shift]);
  const strokes = useMemo(
    () => barStarts(score, fromBar, toBar, bpm).slice(1),
    [score, fromBar, toBar, bpm],
  );
  const heights = bars.map((bar) => bar.midi);

  const [isHeard, setHeard] = useState(!fresh);
  const [showsStaff, setShowsStaff] = useState(false);
  const [checking, setChecking] = useState(false);
  const [hears, setHears] = useState(false);
  const [sang, setSang] = useState<Sang | null>(null);
  const [earlier, setEarlier] = useState<Take | null>(null);
  const recording = useRecording();
  const player = useRef<Sequence | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const startedAt = useRef(performance.now());
  /** The line in the passage's own time, as it is drawn while it is sung. */
  const drawn = useRef<VoicePoint[]>([]);
  const taking = useRef<{ timer: number; take: Taking | null }>({ timer: 0, take: null });
  const mine = useRef<{ sound: Promise<Blob | null>; lead: number } | null>(null);
  const isHere = useRef(true);
  const besides = prefs.value.singWith === 'tune';

  /** How late the microphone runs on this device, as last measured. */
  const late = prefs.value.timing.mic?.offset ?? 0;

  const dropTake = () => {
    window.clearTimeout(taking.current.timer);
    void taking.current.take?.stop();
    taking.current.take = null;
  };

  const onRunDone = ({ origin }: RunOutcome) => {
    const toPassage = (p: VoicePoint): VoicePoint => ({
      ...p,
      ms: (audioTimeOf(p.ms) - origin) * 1000 - late,
    });
    const line = hearing
      .whole()
      .map(toPassage)
      .filter((p) => p.ms > -RUN_UP);
    const sung = judgeSung(line, bars);
    const findings = sungFindings(sung, bars, { isTimed: !!prefs.value.timing.mic });
    const result: DrillResult = {
      ...resultOf({ sung, findings, bars, bpm, target, isMet: (id) => learner().introduced(id) }),
      ms: performance.now() - startedAt.current,
    };
    setSang({
      sung,
      line,
      findings,
      bars,
      shift,
      result,
      bpm,
      marks: sung.notes.map((n, i) => ({ outcome: n.outcome, title: noteWords(bars[i]!, n) })),
    });
    feedbackSound(result.correct);

    const { take } = taking.current;
    taking.current.take = null;
    if (!take) return;
    const lead = perfTimeOf(origin) - take.from;
    mine.current = { sound: take.stop(), lead };
    if (!prefs.value.keepTakes || !isWorthKeeping(sung)) return;
    void (async () => {
      const sound = await mine.current!.sound;
      if (!sound) return;
      const before = (await allTakes()).find(
        (t) => t.notes.song === song.id && t.notes.part === `${fromBar}-${toBar}`,
      );
      await keepTake(sound, {
        song: song.id,
        title: song.title,
        part: `${fromBar}-${toBar}`,
        bars: fromBar === toBar ? `bar ${fromBar}` : `bars ${fromBar} to ${toBar}`,
        shift,
        bpm,
        right: sung.right,
        total: sung.total,
        within: prefs.value.singWithin,
        lead: Math.round(lead),
        notes: noteDown(bars, sung),
        line: thinned(line),
      });
      if (isHere.current && before) setEarlier(before);
    })();
  };

  const run = useTimedRun({ accept: 'voice', onDone: onRunDone });
  const current = useCurrentOnset(run, timeline);
  const isActive = run.phase === 'count' || run.phase === 'play';

  const hearing = useHearing(
    (heard) => {
      if (!isActive || run.demo || !run.origin) return;
      const { audio: origin } = run.origin;
      for (let i = drawn.current.length; i < heard.points.length; i += 1) {
        const p = heard.points[i]!;
        drawn.current.push({ ...p, ms: (audioTimeOf(p.ms) - origin) * 1000 - late });
      }
    },
    { besideApp: besides },
  );

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    return () => {
      isHere.current = false;
      player.current?.stop();
      dropTake();
    };
  }, []);

  const tune = bars.map(({ ms, lengthMs, midi }) => ({
    at: ms / 1000,
    dur: Math.max(0.12, (lengthMs / 1000) * 0.94),
    midi,
  }));
  const countIn = (timeline.countInBeats * timeline.beatMs) / 1000;

  const hear = () => {
    setHeard(true);
    void run.start(timeline, {
      demo: true,
      sound: (origin) => (player.current = playSequence(tune, { startAt: origin })),
    });
  };

  const sing = async (withTune = besides) => {
    if (checking) return;
    setHears(false);
    if (withTune) {
      setChecking(true);
      const isItself = await hearsItself(heights[0]!);
      if (!isHere.current) return;
      setChecking(false);
      if (isItself) return setHears(true);
    }
    hearing.clear();
    drawn.current = [];
    mine.current = null;
    void run.start(timeline, {
      clickThrough: prefs.value.singWith !== 'nothing' && !withTune,
      sound: (origin) => {
        // The first note is given while the app counts, to be hummed along with.
        playNote(heights[0]!, {
          when: origin - countIn,
          dur: Math.min(GIVEN, (2 * timeline.beatMs) / 1000),
          voice: 'hum',
          gain: 0.3,
        });
        if (withTune)
          player.current = playSequence(tune, { startAt: origin, voice: 'hum', gain: ALONG });
        taking.current.timer = window.setTimeout(
          () => (taking.current.take = startTake()),
          Math.max(0, perfTimeOf(origin) - performance.now() - RUN_UP),
        );
      },
    });
  };

  const stop = () => {
    player.current?.stop();
    dropTake();
    run.stop();
  };

  const label = `${def.title}, at ${bpm} beats a minute`;
  const said =
    sang &&
    `${sang.sung.right} of ${sang.sung.total} notes on pitch at ${sang.bpm}` +
      // A tune is the distances between its notes: it may be right and stand elsewhere.
      (sang.sung.moved === 0
        ? ''
        : `, measured from where you began: ${awayWords(sang.sung.moved)} than the app gave it`);
  const { drill, showPicture } = useResultInView(!!sang);
  // What has been sung stays in the picture as it was, wherever the tune is moved to afterwards.
  const shown = sang?.bars ?? bars;
  const drawnAt = shown.map((bar) => bar.midi);
  return (
    <div
      class="drill"
      ref={drill}
      data-testid="drill-sing-chunk"
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-bpm={bpm}
      data-shift={shift}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: sing' : 'Sing'} it
        {score.hasLyrics ? ', with the words or on “la”' : ' on “la”'}. You get the first note, and{' '}
        {countInWords()} of clicks.
      </p>
      {fresh && !sang && (
        <div class="small left" data-testid="sing-how">
          <p>
            Each note is a bar. It stands as high as the note is, and is as long as the note lasts.
            Your voice is the dark line, and the aim is to draw it through the bars. Inside a bar is
            on the note.
            {prefs.value.singWithin === 50 &&
              ' It covers everything that is nearer to this key of a piano than to the next one.'}
          </p>
          <Unhurt />
        </div>
      )}
      <VoiceGraph
        label={label}
        bars={shown}
        beatMs={timeline.beatMs}
        strokes={strokes}
        low={Math.min(...drawnAt)}
        high={Math.max(...drawnAt)}
        points={() => (sang ? sang.line : drawn.current)}
        now={() => {
          if (!sang) return run.position();
          const at = recording.position();
          return at === null ? null : at - mine.current!.lead;
        }}
        isRunning={isActive || recording.playing !== null}
        current={isActive ? current : -1}
        {...(sang ? { marks: sang.marks } : {})}
      />
      {!sang && !isActive && (
        <>
          <div class="row" role="group" aria-label="The key it is sung in">
            <button
              type="button"
              class="chip"
              onClick={() => moveTo(shift - 1)}
              data-testid="key-lower"
            >
              Lower
            </button>
            <button
              type="button"
              class="chip"
              onClick={() => moveTo(shift + 1)}
              data-testid="key-higher"
            >
              Higher
            </button>
            {shift !== fitting.shift && (
              <button
                type="button"
                class="chip"
                onClick={() => moveTo(fitting.shift)}
                data-testid="key-fitting"
              >
                Where it fits best
              </button>
            )}
            <button
              type="button"
              class={`chip${showsStaff ? ' on' : ''}`}
              aria-pressed={showsStaff}
              onClick={() => setShowsStaff(!showsStaff)}
              data-testid="show-staff"
            >
              On the staff
            </button>
          </div>
          <p class="small muted" data-testid="key-words" aria-live="polite">
            {whereWords(score, place)}
          </p>
        </>
      )}
      {showsStaff && <OnTheStaff song={song} fromBar={fromBar} toBar={toBar} shift={shift} />}
      {!sang && !isActive && (
        <TempoRow
          ladder={ladder}
          bpm={bpm}
          target={target}
          best={best}
          disabled={checking}
          onPick={setBpm}
        />
      )}
      {hears && (
        <p class="note-box bad left" data-testid="hears-itself">
          The microphone hears the tune that the app plays along, and could not tell it from you.
          Put headphones on, or sing with the click this time.{' '}
          <button type="button" onClick={() => void sing(false)} data-testid="sing-with-click">
            Sing with the click
          </button>
        </p>
      )}
      {!sang && (
        <Dock playing={isActive}>
          {isActive ? (
            <div class="row">
              <BeatLights
                beatsPerBar={timeline.beatsPerBar}
                beat={run.beat}
                countIn={timeline.countInBeats}
                phase={run.phase}
              />
              <RunStatus demo={run.demo} phase={run.phase} doing="Sing" />
              <button type="button" class="quiet" onClick={stop} data-testid="stop-run">
                Stop
              </button>
            </div>
          ) : (
            <div class="row">
              <button
                type="button"
                class={isHeard ? 'primary big' : ''}
                ref={isHeard ? button : undefined}
                disabled={checking}
                onClick={() => void sing()}
                data-testid="start-run"
              >
                {checking ? 'Checking the headphones…' : 'Sing'}
              </button>
              <button
                type="button"
                class={isHeard ? '' : 'primary big'}
                ref={isHeard ? undefined : button}
                disabled={checking}
                onClick={hear}
                data-testid="hear-run"
              >
                {isHeard ? 'Hear it' : 'Hear it first'}
              </button>
            </div>
          )}
        </Dock>
      )}
      {sang && (
        <>
          <Outcome result={sang.result} auto={false} isPlaced onNext={() => onDone(sang.result)}>
            <p>
              {said}.{' '}
              {sang.sung.right < sang.sung.total && '▲ is too high, ▼ too low, ○ not heard. '}
              {sang.result.correct &&
                (atTarget(sang.bpm, target)
                  ? 'That is the speed the tune is marked at.'
                  : `The tune is marked at ${target}; the next step is ${nextTempo(Math.max(best, sang.bpm), target)}.`)}
              {!sang.result.correct && sang.findings.length === 0 && 'It will come round again.'}
            </p>
            {/* The one thing that explains most stands with the result. The others can wait. */}
            <Finding findings={sang.findings} targets={sang.bars} />
          </Outcome>
          <div class="row">
            {mine.current && (
              <button
                type="button"
                onClick={() => {
                  if (recording.playing) return recording.stop();
                  showPicture();
                  void recording.play('now', () => mine.current!.sound);
                }}
                data-testid="hear-self"
              >
                {recording.playing ? 'Stop' : 'Hear yourself'}
              </button>
            )}
            {sang.sung.moved !== 0 && (
              <button
                type="button"
                onClick={() => moveTo(sang.shift + sang.sung.moved)}
                disabled={shift !== sang.shift}
                data-testid="move-to-me"
              >
                {shift === sang.shift
                  ? 'Move the tune to where I sang it'
                  : 'Moved: from now on it is there'}
              </button>
            )}
          </div>
          {earlier && (
            <p class="small" data-testid="first-take">
              Your first recording of this, {dayPhrase(earlier.at)}: {earlier.notes.right} of{' '}
              {earlier.notes.total} at {earlier.notes.bpm}. It is kept on the Voice page, beside
              this one.
            </p>
          )}
          <OtherFindings findings={sang.findings} targets={sang.bars} />
        </>
      )}
    </div>
  );
}

export function SingPart(props: DrillProps) {
  const songId = props.def.params.songId as string;
  const song = catalog.value.song(songId);
  const keys = useDocs<KeyChoice>(KEY_DOC);
  if (!song) return <p>This song is no longer in your library.</p>;
  if (!keys) return null;
  const chosen = keys.find((k) => k.id === songId)?.data ?? null;
  return (
    <WithRange>
      {(range) => <Passage {...props} song={song} range={range} chosen={chosen} />}
    </WithRange>
  );
}
