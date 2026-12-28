// The Time page: a metronome, the measurements that make timing marks
// fair, and the way into rhythm tapping and playing in time.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { HOST, momentOf } from '../../app/host';
import { href } from '../../app/router';
import {
  catalog,
  forgetTiming,
  learner,
  prefs,
  savePrefs,
  saveTiming,
  type TimingCal,
} from '../../app/state';
import { audioReady, click, perfTimeOf } from '../../audio/engine';
import { micError, micState, onMicFrame, setMicTaps, startMic } from '../../audio/mic';
import { startTransport, type Transport } from '../../audio/transport';
import { HANDS_SETS } from '../../content/hands';
import { RHYTHM_SETS } from '../../content/rhythms';
import { toneLevel } from '../../engine/dsp/biquad';
import { paceWord, tapTempo } from '../../engine/listen/tempo';
import { tempoOf } from '../../engine/score/score';
import { KNOWN_THRESHOLD } from '../../engine/skills/bkt';
import {
  CALIBRATION_SKIP,
  calKind,
  loopback,
  tapAlong,
  type CalKind,
  type LoopbackResult,
  type TapAlongResult,
} from '../../engine/time/calibrate';
import { CLICK_HZ } from '../../engine/time/clicksound';
import { OnsetDetector } from '../../engine/time/onsets';
import { TEMPO_MAX, TEMPO_MIN, clampTempo } from '../../engine/time/tempo';
import { taps } from '../../input/hub';
import { Fold } from '../../ui/Fold';
import { TapPad } from '../../ui/TapPad';
import { BeatLights, KIND_WORDS } from './parts';
import { rem } from '../../ui/rem';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';

const METRO_KEY = 'reprise.metronome';

function recallMetronome(): { bpm: number; perBar: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(METRO_KEY) ?? 'null') as {
      bpm?: unknown;
      perBar?: unknown;
    } | null;
    if (raw && typeof raw.bpm === 'number' && typeof raw.perBar === 'number')
      return {
        bpm: clampTempo(raw.bpm),
        perBar: Math.min(12, Math.max(1, Math.round(raw.perBar))),
      };
  } catch {
    // No storage: start from the usual numbers.
  }
  return { bpm: 80, perBar: 4 };
}

function keepMetronome(bpm: number, perBar: number): void {
  try {
    localStorage.setItem(METRO_KEY, JSON.stringify({ bpm, perBar }));
  } catch {
    // Not kept; nothing depends on it.
  }
}

/** A metronome that runs until it is stopped. */
function Metronome() {
  const [{ bpm, perBar }, setShape] = useState(recallMetronome);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);
  const [volume, setVolume] = useState(prefs.value.clickVolume);
  const transport = useRef<Transport | null>(null);
  const tapTimes = useRef<number[]>([]);
  useEffect(() => () => transport.current?.stop(), []);

  const begin = (tempo: number, beats: number) => {
    transport.current?.stop();
    transport.current = startTransport({
      bpm: tempo,
      beatsPerBar: beats,
      volume,
      accent: prefs.value.clickAccent,
      onBeat: (b) => setBeat(b.index),
    });
    setRunning(true);
  };
  const toggle = async () => {
    if (running) {
      transport.current?.stop();
      transport.current = null;
      setRunning(false);
      setBeat(null);
      return;
    }
    await audioReady();
    begin(bpm, perBar);
  };
  const setTempo = (value: number) => {
    const tempo = clampTempo(value);
    setShape({ bpm: tempo, perBar });
    keepMetronome(tempo, perBar);
    // The tempo changes from the next beat on; the beat in progress keeps its length.
    if (transport.current) transport.current.bpm = tempo;
  };
  const setBar = (beats: number) => {
    setShape({ bpm, perBar: beats });
    keepMetronome(bpm, beats);
    if (running) begin(bpm, beats);
  };
  const tap = (t: number) => {
    tapTimes.current.push(t);
    const reading = tapTempo(tapTimes.current);
    if (reading) setTempo(reading.bpm);
  };

  return (
    <section class="card metronome" data-testid="metronome" data-running={running ? 'yes' : 'no'}>
      <h2>Metronome</h2>
      <div class="metro">
        <button
          type="button"
          class="chip"
          onClick={() => setTempo(bpm - 1)}
          aria-label="One beat a minute slower"
          data-testid="metro-slower"
        >
          −
        </button>
        <div class="metro-number" data-testid="metro-bpm" data-bpm={bpm} aria-live="polite">
          <strong>{bpm}</strong>
          <span class="small muted">beats a minute, {paceWord(bpm)}</span>
        </div>
        <button
          type="button"
          class="chip"
          onClick={() => setTempo(bpm + 1)}
          aria-label="One beat a minute faster"
          data-testid="metro-faster"
        >
          +
        </button>
      </div>
      <RangeInput
        min={TEMPO_MIN}
        max={TEMPO_MAX}
        step={1}
        value={bpm}
        aria-label="Tempo in beats a minute"
        onInput={(e) => setTempo(Number((e.target as HTMLInputElement).value))}
        class="whole-line"
        data-testid="metro-slider"
      />
      <BeatLights beatsPerBar={perBar} beat={beat} countIn={0} phase={running ? 'play' : 'ready'} />
      <div class="row" style={{ justifyContent: 'center' }}>
        <button
          type="button"
          class="primary big"
          onClick={() => void toggle()}
          data-testid="metro-toggle"
        >
          {running ? 'Stop' : 'Start'}
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            tap(momentOf(e));
          }}
          data-testid="metro-tap"
        >
          Tap the speed you want
        </button>
      </div>
      <div class="row" role="group" aria-label="Beats in a bar">
        <span class="small">Beats in a bar:</span>
        {[2, 3, 4, 6].map((n) => (
          <button
            type="button"
            class={`chip${n === perBar ? ' on' : ''}`}
            aria-pressed={n === perBar}
            onClick={() => setBar(n)}
            data-testid={`metro-bar-${n}`}
          >
            {n}
          </button>
        ))}
      </div>
      <label class="row">
        <span class="small">Loudness of the click:</span>
        <RangeInput
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onInput={(e) => {
            const v = Number((e.target as HTMLInputElement).value);
            setVolume(v);
            if (transport.current) transport.current.volume = v;
          }}
          onChange={() => void savePrefs({ clickVolume: volume })}
          data-testid="metro-volume"
        />
        <span class="small muted">
          {volume === 0 ? 'silent: the lights still keep the beat' : `${Math.round(volume * 100)}%`}
        </span>
      </label>
      <p class="small muted">
        {prefs.value.clickAccent ? 'The first beat of each bar clicks higher. ' : ''}The same
        loudness is used in every timed drill.
      </p>
      <Fold name="exact-beat">
        <summary>How the app keeps the beat exact</summary>
        <p class="small">
          {HOST === 'obsidian' ? 'Obsidian' : 'A browser'} has two clocks. Its timers are loose:
          they can fire tens of thousandths of a second late when the page is busy. The sound card's
          clock counts samples and is never late. A metronome that clicked whenever a timer fired
          would wobble with the timer. So the timer is only used to wake up often and look a tenth
          of a second ahead. Each click that falls inside that window is handed to the sound card
          with its exact time. The timer can be sloppy; the click cannot.
        </p>
      </Fold>
    </section>
  );
}

const HOW_WORDS: Record<TimingCal['how'], string> = {
  'tap-along': 'by tapping along',
  drill: 'from a steady-beat drill',
  loopback: 'by the round-trip check (the device alone)',
};

function offsetWords(offset: number): string {
  const ms = Math.round(Math.abs(offset));
  if (ms === 0) return 'on the click';
  return `${ms} ms ${offset < 0 ? 'early' : 'late'}`;
}

/** What has been measured for each kind of input on this device. */
function Measurements() {
  const timing = prefs.value.timing;
  const kinds: CalKind[] = ['touch', 'keys', 'midi', 'mic'];
  const title: Record<CalKind, string> = {
    touch: 'Tapping the screen',
    keys: 'The computer keyboard',
    midi: 'The keyboard cable',
    mic: 'The microphone',
  };
  return (
    <div class="fit">
      <table class="parts" role="table" data-testid="measurements">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader">Input</th>
            <th role="columnheader">Usually arrives</th>
            <th role="columnheader">Measured</th>
            <th role="columnheader" />
          </tr>
        </thead>
        <tbody role="rowgroup">
          {kinds.map((kind) => {
            const cal = timing[kind];
            return (
              <tr
                role="row"
                data-testid={`cal-${kind}`}
                data-offset={cal ? cal.offset.toFixed(1) : ''}
                data-how={cal?.how ?? ''}
              >
                <td role="cell">{title[kind]}</td>
                {cal ? (
                  <>
                    <td role="cell" data-label="Usually arrives">
                      <span>
                        {offsetWords(cal.offset)}
                        <span class="muted"> (within about {Math.round(cal.spread)} ms)</span>
                      </span>
                    </td>
                    <td role="cell" class="small" data-label="Measured">
                      <span>
                        {HOW_WORDS[cal.how]},{' '}
                        {new Date(cal.at).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'long',
                        })}
                      </span>
                    </td>
                    <td role="cell">
                      <button
                        type="button"
                        class="quiet small"
                        onClick={() => void forgetTiming(kind)}
                        data-testid={`forget-${kind}`}
                      >
                        Forget
                      </button>
                    </td>
                  </>
                ) : (
                  <>
                    <td role="cell" class="muted" data-label="Usually arrives">
                      not measured
                    </td>
                    <td role="cell" class="small muted" data-label="Measured">
                      not yet: until it is, runs are marked on evenness
                    </td>
                    <td role="cell" class="none" />
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const CAL_BPM = 100;
const CAL_TICKS = 16;

type TapReport = { kind: CalKind; reading: TapAlongResult } | { kind: null; reading: null };

/** Tapping along to sixteen clicks, to learn where this person's taps usually fall on this device. */
function TapAlong() {
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [beat, setBeat] = useState<number | null>(null);
  const [report, setReport] = useState<TapReport | null>(null);
  /** When the first click is heard, on the page's clock. */
  const [startPerf, setStartPerf] = useState<number | null>(null);
  const transport = useRef<Transport | null>(null);
  const collected = useRef<{ ms: number; source: string }[]>([]);

  useLayoutEffect(() => {
    const off = taps.subscribe((event) => {
      const t = transport.current;
      if (!t) return;
      collected.current.push({ ms: t.msSinceStart(event.t), source: event.source });
    });
    return () => {
      off();
      transport.current?.stop();
      transport.current = null;
      setMicTaps(false);
    };
  }, []);

  const finish = () => {
    const t = transport.current;
    if (!t) return;
    transport.current = null;
    setMicTaps(false);
    setBeat(null);
    const clicks = t.sounded().map((s) => (s.audio - t.start) * 1000);
    const byKind = new Map<CalKind, number[]>();
    for (const tap of collected.current) {
      const kind = calKind(tap.source);
      const list = byKind.get(kind);
      if (list) list.push(tap.ms);
      else byKind.set(kind, [tap.ms]);
    }
    // One kind of input at a time: whichever most of the taps came through.
    let kind: CalKind | null = null;
    for (const [k, list] of byKind)
      if (kind === null || list.length > byKind.get(kind)!.length) kind = k;
    if (kind === null) {
      setReport({ kind: null, reading: null });
    } else {
      const reading = tapAlong(clicks, byKind.get(kind)!);
      if (reading.ok)
        void saveTiming(kind, {
          offset: reading.offset,
          spread: reading.spread,
          n: reading.n,
          how: 'tap-along',
        });
      setReport({ kind, reading });
    }
    setState('done');
  };

  const start = async () => {
    await audioReady();
    collected.current = [];
    setReport(null);
    setMicTaps(prefs.value.micTaps && micState.value === 'on');
    transport.current = startTransport({
      bpm: CAL_BPM,
      beatsPerBar: 4,
      beats: CAL_TICKS,
      startIn: 0.6,
      // Loud enough to follow, whatever the drills are set to.
      volume: Math.max(0.3, prefs.value.clickVolume),
      tailMs: 250,
      onBeat: (b) => {
        setBeat(b.index);
        if (transport.current) setStartPerf(perfTimeOf(transport.current.start));
      },
      onEnd: finish,
    });
    setStartPerf(transport.current.startPerf);
    setState('running');
  };

  const measured = CAL_TICKS - CALIBRATION_SKIP;
  return (
    <div
      data-testid="tap-along"
      data-state={state}
      data-bpm={CAL_BPM}
      data-start={state === 'running' && startPerf !== null ? startPerf.toFixed(1) : ''}
    >
      <h3>Measure by tapping along</h3>
      <p>
        You hear {CAL_TICKS} clicks. Tap along with every one, in the way you mean to play: on the
        screen, on the space bar, or on a key of your keyboard. The first {CALIBRATION_SKIP} are for
        finding the beat; the other {measured} are measured.
      </p>
      <BeatLights
        beatsPerBar={4}
        beat={beat}
        countIn={CALIBRATION_SKIP}
        phase={
          state === 'running'
            ? beat !== null && beat >= CALIBRATION_SKIP
              ? 'play'
              : 'count'
            : 'ready'
        }
      />
      <div class="center" style={{ display: 'grid', gap: rem(0.6), justifyItems: 'center' }}>
        {state !== 'running' && (
          <button
            type="button"
            class="primary"
            onClick={() => void start()}
            data-testid="cal-start"
          >
            {state === 'done' ? 'Measure again' : 'Start the clicks'}
          </button>
        )}
        <TapPad disabled={state !== 'running'} />
      </div>
      {report && report.kind === null && (
        <p class="note-box bad" data-testid="cal-report" data-ok="no">
          No taps arrived, so nothing was measured.
        </p>
      )}
      {report && report.kind !== null && report.reading.ok && (
        <p
          class="note-box good"
          data-testid="cal-report"
          data-ok="yes"
          data-kind={report.kind}
          data-offset={report.reading.offset.toFixed(1)}
          data-spread={report.reading.spread.toFixed(1)}
        >
          Measured from {report.reading.n} taps: your {KIND_WORDS[report.kind]} arrive about{' '}
          <strong>{offsetWords(report.reading.offset)}</strong>, give or take{' '}
          {Math.round(report.reading.spread)} ms. From now on that much is taken off before your
          timing is marked.
        </p>
      )}
      {report && report.kind !== null && !report.reading.ok && (
        <p
          class="note-box bad"
          data-testid="cal-report"
          data-ok="no"
          data-reason={report.reading.reason}
        >
          {report.reading.reason === 'too-few'
            ? `Only ${report.reading.n} of the ${measured} measured clicks had a tap near them, which is too few to trust. Nothing was saved. Tap on every click, from the first one.`
            : `The taps were too uneven to learn from: they scattered about ${Math.round(report.reading.spread)} ms either side of their middle. Nothing was saved. Try again; it steadies quickly.`}
        </p>
      )}
    </div>
  );
}

const LOOP_TICKS = 10;
const LOOP_GAP_SECONDS = 0.35;
/** The level at which the app starts to take a sound for a note (see audio/mic). */
const NOTE_LEVEL = 0.01;

interface LoopReport {
  result: LoopbackResult | null;
  /** Loudest the click's own pitch was at the microphone, 0 to 1. */
  clickLevel: number;
  /** Loudness behind the filter while the clicks played, and in the quiet just before. */
  leak: number;
  quiet: number;
  /** Clicks that the listening code took for a tap or a note. */
  mistaken: number;
  micFailed: boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Plays clicks through the speakers and times their arrival at the microphone: the device's round trip, with no person in it. */
function RoundTrip() {
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [report, setReport] = useState<LoopReport | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setMicTaps(false);
    };
  }, []);

  const run = async () => {
    setState('running');
    setReport(null);
    const ctx = await audioReady();
    if (!(await startMic())) {
      if (alive.current) {
        setReport({ result: null, clickLevel: 0, leak: 0, quiet: 0, mistaken: 0, micFailed: true });
        setState('done');
      }
      return;
    }
    const rate = ctx.sampleRate;
    // A listener tuned to the click's own pitch, so that talk or a television in the room is not taken for it.
    const detector = new OnsetDetector(rate, {
      level: (slice) => toneLevel(slice, CLICK_HZ, rate),
      floor: 0.004,
      refractoryMs: 150,
    });
    const first = ctx.currentTime + 0.7;
    const volume = Math.max(0.5, prefs.value.clickVolume);
    const heard: number[] = [];
    const quietLevels: number[] = [];
    const mistakenAt: number[] = [];
    let clickLevel = 0;
    let leak = 0;
    let lastHeard = -Infinity;
    setMicTaps(true);
    const offTaps = taps.subscribe((event) => {
      if (event.source === 'mic') mistakenAt.push(event.t);
    });
    const offFrames = onMicFrame((frame) => {
      const end = frame.audioTime * 1000;
      for (const onset of detector.push(frame.samples, end)) {
        heard.push(onset.t);
        lastHeard = onset.t;
      }
      if (frame.audioTime < first - 0.05) quietLevels.push(frame.rms);
      else {
        clickLevel = Math.max(clickLevel, toneLevel(frame.samples, CLICK_HZ, rate));
        // The filtered level in the moments a click was arriving: what the note finder sees of it.
        if (end - lastHeard <= 45) leak = Math.max(leak, frame.rms);
      }
    });
    const clicks: number[] = [];
    for (let i = 0; i < LOOP_TICKS; i += 1)
      clicks.push(click(first + i * LOOP_GAP_SECONDS, false, volume) * 1000);
    await sleep((first - ctx.currentTime + LOOP_TICKS * LOOP_GAP_SECONDS + 0.5) * 1000);
    offFrames();
    offTaps();
    setMicTaps(false);
    if (!alive.current) return;
    const result = loopback(clicks, heard);
    if (result.ok)
      await saveTiming('mic', {
        offset: result.delay,
        spread: result.spread,
        n: result.n,
        how: 'loopback',
      });
    const sorted = [...quietLevels].sort((a, b) => a - b);
    setReport({
      result,
      clickLevel,
      leak,
      quiet: sorted[sorted.length >> 1] ?? 0,
      mistaken: mistakenAt.length,
      micFailed: false,
    });
    setState('done');
  };

  const r = report;
  return (
    <div data-testid="round-trip" data-state={state}>
      <h3>Measure the microphone's delay</h3>
      <p>
        When you play to the microphone, two delays stand between you and the app: the click takes a
        moment to leave the speakers, and your note takes a moment to come in. This check plays{' '}
        {LOOP_TICKS} clicks through the speakers and times each one's arrival at the microphone.
        That is both delays together, with no person in it. Use the speakers, at the loudness you
        practise at, with the microphone where it will be.
      </p>
      <button
        type="button"
        class="primary"
        disabled={state === 'running'}
        onClick={() => void run()}
        data-testid="loop-start"
      >
        {state === 'running' ? 'Listening…' : state === 'done' ? 'Run it again' : 'Run the check'}
      </button>
      {r && r.micFailed && (
        <p class="note-box bad" data-testid="loop-report" data-ok="no" data-reason="no-mic">
          The microphone could not be switched on
          {micError.value ? ` (${micError.value})` : ''}. The{' '}
          <a href={href('setup')}>Set-up check</a> shows what the app is allowed to use.
        </p>
      )}
      {r && !r.micFailed && r.result && (
        <div
          data-testid="loop-report"
          data-ok={r.result.ok ? 'yes' : 'no'}
          data-reason={r.result.ok ? '' : r.result.reason}
          data-delay={r.result.ok ? r.result.delay.toFixed(1) : ''}
          data-spread={r.result.spread.toFixed(1)}
          data-n={r.result.n}
          data-click-level={r.clickLevel.toFixed(4)}
          data-leak={r.leak.toFixed(4)}
          data-quiet={r.quiet.toFixed(4)}
          data-mistaken={r.mistaken}
        >
          {r.result.ok ? (
            <p class="note-box good">
              The click took <strong>{Math.round(r.result.delay)} ms</strong> to go out and come
              back, steady to within {Math.max(1, Math.round(r.result.spread))} ms over {r.result.n}{' '}
              clicks. That is this device's round trip. It is now taken off everything the
              microphone hears before its timing is marked.
            </p>
          ) : r.result.reason === 'not-heard' ? (
            <p class="note-box">
              The microphone heard {r.result.n} of the {LOOP_TICKS} clicks, too few to measure. With
              headphones on that is exactly what should happen, and it also means the click cannot
              disturb the listening. Without a round-trip figure, what the microphone hears is
              marked on its evenness. To measure it, let the click play through the speakers and run
              the check again.
            </p>
          ) : (
            <p class="note-box bad">
              The delay kept changing from click to click (by about {Math.round(r.result.spread)}{' '}
              ms), so nothing was saved. Wireless speakers and headphones do this. A wired
              connection gives a delay that stays put.
            </p>
          )}
          {r.result.n > 0 && (
            <p class="small" data-testid="leak-line">
              {r.mistaken === 0 && r.leak < NOTE_LEVEL * 0.8 ? (
                <>
                  The click itself stays out of the way: behind the filter that removes it, the
                  microphone's level was {r.leak.toFixed(3)} while the clicks played, and the app
                  only starts listening for a note at {NOTE_LEVEL.toFixed(3)}. No click was taken
                  for playing.
                </>
              ) : (
                <>
                  The click is getting through to the listening code
                  {r.mistaken > 0 ? ` (${r.mistaken} of the clicks were taken for a tap)` : ''}:
                  behind the filter the level reached {r.leak.toFixed(3)}, and a note starts at{' '}
                  {NOTE_LEVEL.toFixed(3)}. Turn the click down, move the microphone away from the
                  speaker, or use headphones.
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Status(props: { skill: string }) {
  const state = learner().get(props.skill);
  if (!state) return <span class="pill">new</span>;
  if (state.pKnow >= KNOWN_THRESHOLD) return <span class="pill good">known</span>;
  return <span class="pill warn">learning</span>;
}

export function TimeScreen() {
  const songs = catalog.value.allSongs();
  const model = learner();
  return (
    <main class="page" data-testid="time">
      <PageTop title="Time" label="Play" tone="slate" />
      <p>
        A tune is notes in the right order <em>and</em> at the right moments. This page is for the
        moments: a steady click to play against, rhythms to tap, and your songs played in time.{' '}
        <a href={href('why/beat')}>Why music has a beat</a>.
      </p>

      <Metronome />

      <section class="card">
        <h2>Rhythm tapping</h2>
        <p class="small muted">
          Two bars at a time, tapped against the click. Sessions bring these in when a song needs
          them; any of them can be started here.
        </p>
        <div class="tiles">
          {RHYTHM_SETS.map((set) => (
            <a
              class="tile"
              href={href(`practise/rhythm.${set.id}`)}
              data-testid={`rhythm-${set.id}`}
            >
              <strong>{set.title}</strong>
              <span class="small muted">
                {set.meter}, {set.bpm} beats a minute
              </span>
              <span>
                <Status skill={`rhythm.${set.id}`} />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section class="card" data-testid="two-hands-card">
        <h2>Two hands, one rhythm</h2>
        <p class="small muted">
          One finger of each hand, on two buttons. No instrument is needed, so a phone will do. What
          you learn is whose turn it is, before ten fingers have to find their keys.{' '}
          <a href={href('why/two-hands')}>Why both hands are hard</a>
        </p>
        <div class="tiles">
          {HANDS_SETS.map((set) => (
            <a class="tile" href={href(`practise/hands.${set.id}`)} data-testid={`hands-${set.id}`}>
              <strong>{set.title}</strong>
              <span class="small muted">
                {set.meter}, {set.bpm} beats a minute
              </span>
              <span>
                <Status skill={`hands.${set.id}`} />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section class="card">
        <h2>Your songs in time</h2>
        <p class="small muted">
          Each song is learned slowly and raised in steps to the speed it is marked at. The parts of
          a song are on its own page; these go straight to the whole tune.
        </p>
        <div class="fit">
          <table class="parts" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Song</th>
                <th role="columnheader">Marked at</th>
                <th role="columnheader">Best so far</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {songs.map((song) => {
                // All of a short song is a part of its own. A long one is played through.
                const { all, through } = catalog.value.path(song.id)!;
                const id = all.length === 1 ? all[0]!.time : through;
                const best = model.get(id)?.level ?? 0;
                return (
                  <tr role="row">
                    <td role="cell">
                      <a href={href(`practise/${id}`)} data-testid={`tune-time-${song.id}`}>
                        {song.title}
                      </a>
                    </td>
                    <td role="cell" data-label="Marked at">
                      {Math.round(tempoOf(song.score))}
                    </td>
                    <td role="cell" data-label="Best so far" data-testid={`tune-best-${song.id}`}>
                      {best > 0 ? best : '·'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card" data-testid="fair-marks">
        <h2>Making the marks fair</h2>
        <p>
          The app compares the moment you play with the moment of the click. Both moments pass
          through the device on the way, and every device adds its own small delays: sound takes
          time to leave the speakers, and a tap or a note takes time to arrive. Left alone, those
          delays would be marked against you. So the app measures how late each kind of input
          usually arrives here, and takes that much off first.{' '}
          <a href={href('why/latency')}>Why the app asks you to calibrate</a>.
        </p>
        <Measurements />
        <p class="small muted">
          Two different things are measured. Tapping along gives the usual gap between the click and{' '}
          <em>your</em> tap. That mixes the device's delay with your own habit (most people tap a
          little ahead of a steady click), so it is the right thing to mark you against and not a
          measurement of the device. The round-trip check has no person in it: that one is the
          device alone. Measure again when the path of the sound changes: headphones, a wireless
          speaker, a different microphone.
        </p>
        <TapAlong />
        <RoundTrip />
        <label
          class="row"
          style={{ marginTop: rem(0.8), flexWrap: 'nowrap', alignItems: 'flex-start' }}
        >
          <input
            type="checkbox"
            checked={prefs.value.micTaps}
            onChange={(e) => {
              const on = (e.target as HTMLInputElement).checked;
              void savePrefs({ micTaps: on });
              if (on) void startMic();
            }}
            data-testid="mic-taps"
          />
          <span>
            Let a clap or a tap on the table count as a tap in rhythm drills (heard through the
            microphone).
          </span>
        </label>
        <p class="small muted">
          Off unless you switch it on: a room is full of sudden sounds that are not you.
        </p>
      </section>
    </main>
  );
}
