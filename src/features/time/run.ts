// One timed run: a count-in, then the passage, with the metronome keeping the
// beat throughout (heard all the way, or only in the count-in if the learner
// wants it so) and every tap or note written down against the metronome's own
// clock.
//
// What "against the metronome's own clock" means: each click is given to the
// sound card with an exact time on the audio clock. A tap arrives with a
// time on the page's clock. The browser can say which moment of the audio
// clock was coming out of the speakers at any moment of the page's clock, so
// a tap's time is turned into "this far into the passage, as heard".

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { pause } from '../../app/player';
import { prefs } from '../../app/state';
import { audioReady, audioTimeOf, isHeld, perfTimeOf } from '../../audio/engine';
import { micState, setMicTaps } from '../../audio/mic';
import { startTransport, type Transport } from '../../audio/transport';
import { calKind } from '../../engine/time/calibrate';
import { judgeRun, type PlayedEvent, type RunJudgement } from '../../engine/time/match';
import type { Timeline } from '../../engine/time/timeline';
import { midiKeys, notes, taps } from '../../input/hub';

/** ready: waiting to start. count: the count-in. play: the passage. done: judged. */
export type RunPhase = 'ready' | 'count' | 'play' | 'done';

/** How long after the last beat has passed the run stays open, so that a note heard late by the microphone still counts. */
const TAIL_MS = 380;
/** Seconds from pressing Start to the first click. */
const START_IN = 0.35;

export interface RunKey {
  /** Milliseconds from the passage's first bar line, as stamped. */
  ms: number;
  midi: number;
  /** MIDI channel, 1 to 16. */
  channel: number;
}

export interface RunOutcome {
  timeline: Timeline;
  judgement: RunJudgement;
  played: PlayedEvent[];
  /** Every key that came down the cable during the run, on every channel. */
  keys: RunKey[];
  /** Audio-clock time of the passage's first bar line, in seconds. */
  origin: number;
}

interface LiveRun {
  transport: Transport;
  timeline: Timeline;
  /** Audio-clock time of the passage's first bar line, in seconds. */
  origin: number;
  demo: boolean;
  played: (PlayedEvent & { raw?: number })[];
  keys: RunKey[];
}

export interface TimedRunOptions {
  /**
   * taps: any marked moment counts, whatever it came from. notes: played notes, with their pitch.
   * voice: nothing but what the drill itself reports with `heard`.
   */
  accept: 'taps' | 'notes' | 'voice';
  /** Cable notes below this key are the left hand and are left out of the melody. */
  ignoreBelow?: number;
  onDone: (outcome: RunOutcome) => void;
}

export interface StartOptions {
  /** True to play the passage to the learner instead of listening to them. */
  demo?: boolean;
  /** Called once the run is laid out, with the audio-clock time of the passage's first bar line: the moment to line sounds up with. */
  sound?: (origin: number) => void;
  /** Whether the click goes on after the count-in, where the drill has a rule of its own for that. */
  clickThrough?: boolean;
}

/** A passage with nothing in it, for a drill whose song or rhythm has gone missing. */
export const EMPTY_TIMELINE: Timeline = {
  bpm: 60,
  beatsPerBar: 4,
  beatMs: 1000,
  clicksPerBeat: 1,
  countInBeats: 4,
  beats: 0,
  lengthMs: 0,
  onsets: [],
  chords: [],
};

/** How late each input usually runs on this device, as last measured, by the name the input goes by. */
export function storedOffsets(): Record<string, number | undefined> {
  const timing = prefs.value.timing;
  const out: Record<string, number | undefined> = {};
  for (const source of ['midi', 'mic', 'screen', 'keys', 'pad'])
    out[source] = timing[calKind(source)]?.offset;
  return out;
}

export function useTimedRun(options: TimedRunOptions) {
  const [phase, setPhase] = useState<RunPhase>('ready');
  const [demo, setDemo] = useState(false);
  /** The latest click that has sounded, counted from the first one of the count-in, or null before any. */
  const [beat, setBeat] = useState<number | null>(null);
  /** When the passage's first bar line is heard: on the audio clock (seconds) and the page's clock (ms). */
  const [origin, setOrigin] = useState<{ audio: number; perf: number } | null>(null);
  const live = useRef<LiveRun | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(options);
  latest.current = options;

  // Attached before the first paint, so that nothing played straight away is lost.
  useLayoutEffect(() => {
    mounted.current = true;
    const at = (run: LiveRun, t: number) => (audioTimeOf(t) - run.origin) * 1000;
    /** The run that listens to the learner. While it is held it listens to nobody. */
    const listening = () => (live.current?.demo || isHeld.peek() ? null : live.current);
    const offTaps = taps.subscribe((event) => {
      const run = listening();
      if (!run || latest.current.accept !== 'taps') return;
      run.played.push({
        ms: at(run, event.t),
        source: event.source,
        ...(event.midi !== undefined ? { key: event.midi } : {}),
      });
    });
    const offNotes = notes.subscribe((event) => {
      const run = listening();
      if (!run || latest.current.accept !== 'notes') return;
      if (event.source !== 'mic') {
        run.played.push({ ms: at(run, event.t), source: event.source, midi: event.midi });
        return;
      }
      if (event.confirm) {
        // The microphone's second word on a note: it really was held, so it may count as a wrong note too.
        const first = run.played.find((p) => p.raw === event.t && p.midi === event.midi);
        if (first) first.sure = true;
        return;
      }
      run.played.push({
        ms: at(run, event.onset ?? event.t),
        source: 'mic',
        midi: event.midi,
        sure: false,
        raw: event.t,
      });
    });
    const offKeys = midiKeys.subscribe((event) => {
      const run = listening();
      if (!run) return;
      run.keys.push({ ms: at(run, event.t), midi: event.midi, channel: event.channel });
    });
    return () => {
      mounted.current = false;
      offTaps();
      offNotes();
      offKeys();
      live.current?.transport.stop();
      live.current = null;
      setMicTaps(false);
    };
  }, []);

  const finish = () => {
    const run = live.current;
    if (!run) return;
    live.current = null;
    setMicTaps(false);
    if (!mounted.current) return;
    setBeat(null);
    if (run.demo) {
      setPhase('ready');
      setDemo(false);
      return;
    }
    const { ignoreBelow } = latest.current;
    const judgement = judgeRun(run.timeline, run.played, {
      stored: storedOffsets(),
      ...(ignoreBelow !== undefined ? { ignoreBelow } : {}),
    });
    setPhase('done');
    latest.current.onDone({
      timeline: run.timeline,
      judgement,
      played: run.played.map(({ raw: _raw, ...event }) => event),
      keys: run.keys,
      origin: run.origin,
    });
  };

  /** Starts the count-in. Call from a tap or key press: a browser lets sound begin only then. */
  const start = async (timeline: Timeline, startOptions: StartOptions = {}) => {
    if (live.current || starting.current || timeline.onsets.length === 0) return;
    pause();
    starting.current = true;
    try {
      await audioReady();
    } finally {
      starting.current = false;
    }
    if (!mounted.current || live.current) return;
    const { clicksPerBeat } = timeline;
    const countIn = timeline.countInBeats * clicksPerBeat;
    const transport = startTransport({
      bpm: timeline.bpm * clicksPerBeat,
      beatsPerBar: timeline.beatsPerBar * clicksPerBeat,
      clicksPerBeat,
      beats: countIn + Math.max(1, Math.ceil(timeline.beats * clicksPerBeat - 1e-6)),
      startIn: START_IN,
      volume: prefs.value.clickVolume,
      accent: prefs.value.clickAccent,
      ...((startOptions.clickThrough ?? prefs.value.clickThrough) ? {} : { clickUntil: countIn }),
      tailMs: TAIL_MS,
      onBeat: (b) => {
        if (!mounted.current) return;
        setBeat(b.index);
        // In its first moments a sound clock's link to the page's clock is still settling; keep the shown moment current.
        const run = live.current;
        if (run) setOrigin({ audio: run.origin, perf: perfTimeOf(run.origin) });
        if (b.index >= countIn) setPhase('play');
      },
      onEnd: finish,
    });
    const audioOrigin = transport.start + (timeline.countInBeats * 60) / timeline.bpm;
    live.current = {
      transport,
      timeline,
      origin: audioOrigin,
      demo: !!startOptions.demo,
      played: [],
      keys: [],
    };
    if (!startOptions.demo && latest.current.accept === 'taps')
      setMicTaps(prefs.value.micTaps && micState.value === 'on');
    setDemo(!!startOptions.demo);
    setBeat(null);
    setOrigin({ audio: audioOrigin, perf: perfTimeOf(audioOrigin) });
    setPhase('count');
    startOptions.sound?.(audioOrigin);
  };

  /** Stops a run that is under way without judging it. */
  const stop = () => {
    const run = live.current;
    if (!run) return;
    run.transport.stop();
    live.current = null;
    setMicTaps(false);
    setBeat(null);
    setDemo(false);
    setPhase('ready');
  };

  /** Back to the start after a finished run, for another go. */
  const reset = () => {
    if (live.current) return;
    setPhase('ready');
    setBeat(null);
  };

  /** Milliseconds into the passage right now, as heard. Negative during the count-in; null when nothing is running. */
  const position = (): number | null => {
    const run = live.current;
    return run ? (audioTimeOf(performance.now()) - run.origin) * 1000 : null;
  };

  /** Reports a voice that has come in, at a moment on the page's clock. */
  const heard = (t: number) => {
    const run = live.current;
    if (!run || run.demo || latest.current.accept !== 'voice') return;
    run.played.push({ ms: (audioTimeOf(t) - run.origin) * 1000, source: 'mic' });
  };

  return { phase, demo, beat, origin, start, stop, reset, position, heard };
}

export type TimedRun = ReturnType<typeof useTimedRun>;

/**
 * Which written note the passage has reached, redrawn as the run goes: the
 * index into the timeline's notes, or -1 before the first one.
 */
export function useCurrentOnset(run: TimedRun, timeline: Timeline): number {
  const [index, setIndex] = useState(-1);
  const active = run.phase === 'count' || run.phase === 'play';
  useLayoutEffect(() => {
    if (!active) {
      setIndex(-1);
      return;
    }
    // Frames are drawn by the window the app is seen in.
    const shown = viewWindow();
    let frame = 0;
    const step = () => {
      const now = run.position();
      if (now !== null) {
        let reached = -1;
        // The mark moves on a touch before the note is due, as a reading eye does.
        for (let i = 0; i < timeline.onsets.length; i += 1)
          if (timeline.onsets[i]!.ms <= now + 60) reached = i;
        setIndex(reached);
      }
      frame = shown.requestAnimationFrame(step);
    };
    frame = shown.requestAnimationFrame(step);
    return () => shown.cancelAnimationFrame(frame);
  }, [active, timeline]);
  return index;
}
