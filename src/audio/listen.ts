// The microphone as an ear for several notes at once, while they sound.
//
// The ordinary way of hearing a note (engine/input/ear.ts) measures how often
// the air swings in a second. That is quick and exact, and it knows one note at
// a time: two strings together have no single answer. Here every bit of sound
// goes to a helper beside the page (see ears.ts), who draws the picture of all
// 88 keys, and the picture grows with the music. It is about three tenths of a
// second behind.

import { LowPass } from '../engine/dsp/biquad';
import { Growing, type SoFar } from '../engine/transcribe/live';
import { secondsAt } from '../engine/transcribe/net';
import { RATE } from '../engine/transcribe/picture';
import { Resampler } from '../engine/transcribe/rate';
import { MIC_TEXT } from '../app/micwords';
import { CalledOff, NoEars, theEars } from './ears';
import { holdNotes, micSampleRate, micState, onMicFrame, startMic, stopMic } from './mic';

/** So much new sound is waited for before the picture is brought up to date, in seconds. */
const SOME = 0.12;
/** The metronome's clicks lie above this, and the keys of a piano below: in hertz. */
const BELOW_CLICKS = 3000;

export interface Listener {
  /** Sound has come in, at the rate of the picture. */
  onSound?(some: Float32Array): void;
  /** The picture has grown. */
  onMore(so: SoFar): void;
  /** It is over, and nobody here has ended it: the microphone is gone (null), or something went wrong, in words. */
  onOver(why: string | null): void;
}

export interface Hearing {
  /** Null once it listens, or why it cannot, in words. */
  readonly begun: Promise<string | null>;
  readonly picture: Growing;
  /** When a column of the picture was heard: in seconds, on the clock of the sound card. */
  timeOf(column: number): number;
  /** Waits until the picture reaches this moment of that clock, but not for ever. */
  reaches(time: number): Promise<void>;
  /** Ends it, and lets the microphone go if that is wanted. */
  end(): void;
}

/** Longer than this nobody waits for the last of the picture, in milliseconds. */
const PATIENCE = 4000;

/** What went wrong, in words for the page. */
export function inWords(error: unknown): string {
  const why = error instanceof Error ? error.message : String(error);
  return error instanceof NoEars ? why : `Something went wrong. (${why})`;
}

export function listen(
  { onSound, onMore, onOver }: Listener,
  {
    /** The app itself keeps the beat meanwhile, and its clicks are not to be heard. */
    hasClicks = false,
    /** The microphone is let go at the end, whoever had switched it on. */
    letsGo = false,
  } = {},
): Hearing {
  const picture = new Growing();
  const wasOn = micState.value === 'on';
  let isOver = false;
  let first: number | null = null;
  let taken: (() => void)[] = [];
  let waiting: { time: number; done: () => void }[] = [];
  const timeOf = (column: number) => (first ?? 0) + secondsAt(column);

  const stop = () => {
    if (isOver) return;
    isOver = true;
    for (const undo of taken) undo();
    taken = [];
    for (const { done } of waiting.splice(0)) done();
    if (letsGo) stopMic();
  };
  const over = (why: string | null) => {
    if (isOver) return;
    stop();
    onOver(why);
  };

  const begin = async (): Promise<string | null> => {
    const coming = theEars(1).catch(inWords);
    const isOn = await startMic();
    const helper = await coming;
    if (!isOn || typeof helper === 'string' || isOver) {
      // Nobody listens, so the microphone is let go again.
      if (isOn && !wasOn) stopMic();
      if (typeof helper !== 'string') helper.end();
      isOver = true;
      return !isOn ? MIC_TEXT[micState.value] : typeof helper === 'string' ? helper : null;
    }
    const rate = new Resampler(micSampleRate());
    const softer = [
      new LowPass(micSampleRate(), BELOW_CLICKS),
      new LowPass(micSampleRate(), BELOW_CLICKS),
    ];
    let pieces: Float32Array[] = [];
    let [length, isBusy, isFirst] = [0, false, true];

    const bringUpToDate = async () => {
      if (isBusy || length < SOME * RATE) return;
      isBusy = true;
      const sound = new Float32Array(length);
      let at = 0;
      for (const one of pieces) {
        sound.set(one, at);
        at += one.length;
      }
      [pieces, length] = [[], 0];
      try {
        const so = await helper.do('live', { sound, isFirst });
        isFirst = false;
        picture.take(so);
        if (isOver) return;
        onMore(so);
        const there = timeOf(picture.columns);
        for (const one of waiting.filter(({ time }) => time <= there)) one.done();
        waiting = waiting.filter(({ time }) => time > there);
      } catch (error) {
        if (!(error instanceof CalledOff)) over(inWords(error));
      }
      isBusy = false;
    };

    taken = [
      holdNotes(),
      onMicFrame(({ samples, audioTime }) => {
        first ??= audioTime - samples.length / micSampleRate();
        const some = rate.push(
          hasClicks ? softer.reduce((sound, one) => one.process(sound), samples) : samples,
        );
        if (some.length === 0) return;
        pieces.push(some);
        length += some.length;
        onSound?.(some);
        void bringUpToDate();
      }),
      micState.subscribe((state) => {
        // (The microphone was unplugged, or something else has taken it.)
        if (state === 'off') setTimeout(() => over(null), 0);
      }),
      () => helper.end(),
    ];
    return null;
  };

  return {
    begun: begin(),
    picture,
    timeOf,
    reaches: (time) =>
      new Promise((done) => {
        if (isOver || timeOf(picture.columns) >= time) return done();
        waiting.push({ time, done });
        setTimeout(done, PATIENCE);
      }),
    end: stop,
  };
}
