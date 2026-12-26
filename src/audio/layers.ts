// Recordings that belong together and run side by side, such as the instruments
// of a beat, each in a file of its own. Any of them can be switched off while
// the others go on. A stretch of them goes round and round, and the sound card
// itself does the turning, so that nothing can drift.

import type { Cue, Running } from '../engine/player/piece';
import { audio, endOwnSounds, noteOwnSound, output, wayInto, type Way } from './engine';
import { lacking, latenessOf } from './instruments';

export interface Layered {
  /** What the sounds are kept under while they are in memory. */
  key: string;
  layers: readonly { id: string; file: () => Promise<ArrayBuffer> }[];
  /**
   * Whether each file begins with one sample that stands alone in silence (see
   * scripts/beats.py). Decoders put a moment of silence before everything, and
   * not all of them the same: by that sample the shift is found.
   */
  marked: boolean;
  /** Where the round begins in the files as they were made, and how long it is, in seconds. */
  from: number;
  long: number;
  /** The soft clip behind the sum of the layers: how far that is turned up before each round of it after the first. */
  clip?: readonly number[];
  /** What the page says where the sound cannot be had. */
  missing?: string;
}

const MISSING =
  'Its sound could not be fetched. Press play once more when this device is connected. It is needed only once.';

interface Unpacked {
  id: string;
  buffer: AudioBuffer;
  late: number;
}

/** The sounds of one piece, unpacked or on their way. */
interface Held {
  key: string;
  all: Promise<Unpacked[]>;
  of: number;
  here: number;
  /** Whether something waits for them that is to be heard: then the page says how far they have come. */
  isAwaited: boolean;
}

/**
 * The sounds that were unpacked last. Eight instruments of half a minute take
 * seventy million bytes, and a whole song in one file as much. So only those of
 * one piece are kept.
 */
let held: Held | null = null;

/** Gives back the room that they take. */
export const dropLayers = (): void => void (held = null);

function sayHere({ of, here, isAwaited }: Held, failed: string | null = null): void {
  if (isAwaited) lacking.value = failed || here < of ? { of, here, failed } : null;
}

async function unpack({ layers, marked }: Layered, onHere: () => void): Promise<Unpacked[]> {
  // This kind of context may work before anybody has touched the page. It unpacks to the sound
  // card's own number of samples a second, so that nothing is converted twice.
  const context = new OfflineAudioContext(2, 1, audio().sampleRate);
  return Promise.all(
    layers.map(async ({ id, file }) => {
      // (Unpacking takes the bytes away from whoever holds them, hence the copy.)
      const buffer = await context.decodeAudioData((await file()).slice(0));
      onHere();
      const late = marked ? latenessOf(buffer.getChannelData(0), buffer.sampleRate) : 0;
      return { id, buffer, late };
    }),
  );
}

/** The sounds, unpacked, or found again. */
function soundsOf(sound: Layered): Held {
  if (held?.key === sound.key) return held;
  const all = unpack(sound, () => {
    mine.here += 1;
    sayHere(mine);
  });
  const mine: Held = { key: sound.key, all, of: sound.layers.length, here: 0, isAwaited: false };
  held = mine;
  // What could not be had is asked for anew the next time.
  all.catch(() => {
    if (held === mine) held = null;
  });
  return mine;
}

// ---- the last thing on the desk ------------------------------------------------------------

/** The soft clip that the beats were mixed into: up to its knee sound passes, and above it is rounded off towards its top. */
const TOP = 0.93;
const KNEE = 0.62;
function clipped(x: number): number {
  const over = Math.abs(x) / TOP - KNEE;
  if (over <= 0) return x;
  return Math.sign(x) * TOP * (KNEE + (1 - KNEE) * Math.tanh(over / (1 - KNEE)));
}
/** The loudest that the layers come to together, as a multiple of the most a sound card takes. */
const MOST = 2;

/**
 * Behind the sum of all layers, as it was when the beats were mixed: only with
 * it do they sound together as they were judged. It cannot be shared out among
 * them, for how much it takes away hangs on all of them at once.
 */
function clipper(
  ctx: AudioContext,
  turnedUp: readonly number[],
): [first: AudioNode, last: AudioNode] {
  const points = 16_385;
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i += 1) {
    const x = ((2 * i) / (points - 1) - 1) * MOST;
    curve[i] = turnedUp.reduce((y, gain) => clipped(y * gain), clipped(x));
  }
  const less = ctx.createGain();
  less.gain.value = 1 / MOST;
  const bend = ctx.createWaveShaper();
  bend.curve = curve;
  // A bend makes new, higher tones. Worked out at four times the speed, those that are too high for the sound card do not fold back.
  bend.oversample = '4x';
  less.connect(bend);
  return [less, bend];
}

/** How loud a beat is, next to everything else that sounds. */
const LOUD = 0.6;
/** A moment for the sound card to get ready, and one in which a beat that is stopped fades, in seconds. */
const SOON = 0.06;
const FADE = 0.03;
/** So long before a sound is due the sound card has to know of it, in seconds, and so much notice it is given at the most. */
const NOTICE = 0.02;
const LONGEST_NOTICE = 1;

/**
 * Plays some layers together, from a moment of their round on, as soon as they
 * are all there. At another rate than 1 they are also higher or lower, as a
 * record is on a turntable that runs at another speed: nothing is stretched, so
 * nothing is smeared.
 */
export function playLayers(
  sound: Layered,
  options: {
    /** Where in the round it begins, in seconds as they are heard. */
    from: number;
    rate: number;
    silent: ReadonlySet<string>;
    onFail: () => void;
    cue?: Cue | undefined;
  },
): Omit<Running, 'at'> & { elapsed: () => number } {
  // A browser lets a page sound only from a click on.
  const ctx = audio();
  const { from, rate, onFail, cue } = options;
  const off = new Set(options.silent);
  const ways = new Map<string, Way>();
  const faded = new Map<string, Parameters<Way['fade']>[0]>();
  const level = ctx.createGain();
  level.gain.value = LOUD;
  level.connect(output());
  let sources: AudioBufferSourceNode[] = [];
  let start: number | null = null;
  let isOver = false;

  const begin = (all: readonly Unpacked[]) => {
    const [first, last] = sound.clip ? clipper(ctx, sound.clip) : [level, null];
    last?.connect(level);
    const hz = ctx.sampleRate;
    // All of it lies on whole samples: where it begins, by the clock and in the file, and how long the round is.
    // That moves a bar line by a hundred-thousandth of a second at the most, and it lets the sound card hand on the
    // recordings untouched: from a place between two samples it would have to make every sample anew out of its two
    // neighbours, which takes the shine off cymbals.
    const leads = all.map(({ buffer, late }) =>
      Math.round(Math.min(sound.from + late, Math.max(0, buffer.duration - 0.1)) * hz),
    );
    // (A file may end a hair before its last bar does.)
    const long = Math.min(
      Math.round(sound.long * hz),
      ...all.map(({ buffer }, i) => buffer.length - leads[i]!),
    );
    const into = Math.round(from * rate * hz);
    for (const { id } of all) {
      const way = wayInto(first, !off.has(id));
      way.fade(faded.get(id) ?? []);
      ways.set(id, way);
    }
    // One that is told to begin at a moment that has gone by begins at once, and lags behind the others for good. The
    // page may be held up between telling the first and the last, on a busy phone above all: then they are told anew.
    let at: number;
    /** When it was due to begin: that may have gone by. */
    let due: number;
    let isInTime: boolean;
    let ahead = SOON;
    do {
      for (const source of sources) {
        source.stop();
        source.disconnect();
      }
      sources = all.map(({ id, buffer }, i) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = rate;
        source.loopStart = leads[i]! / hz;
        source.loopEnd = (leads[i]! + long) / hz;
        source.connect(ways.get(id)!.into);
        return source;
      });
      const asked = performance.now();
      const soonest = Math.ceil((ctx.currentTime + ahead) * hz) / hz;
      due = cue ? Math.ceil(cue.when(soonest) * hz) / hz : soonest;
      at = Math.max(due, soonest);
      const begins = (into + Math.round((at - due) * rate * hz)) % long;
      sources.forEach((source, i) => source.start(at, (leads[i]! + begins) / hz));
      isInTime = performance.now() - asked < (ahead - NOTICE) * 1000;
      ahead *= 2;
    } while (!isInTime && ahead <= LONGEST_NOTICE);
    noteOwnSound(null, at, Infinity, level);
    start = due;
    if (cue) end(due + cue.long);
  };
  /** Lets all of it fade out until some moment. */
  const end = (t: number, loud = LOUD) => {
    level.gain.setValueAtTime(loud, Math.max(ctx.currentTime, t - FADE));
    level.gain.linearRampToValueAtTime(0, t);
    for (const source of sources) source.stop(t + 0.01);
    endOwnSounds(level, t);
  };

  const mine = soundsOf(sound);
  mine.isAwaited = true;
  sayHere(mine);
  mine.all.then(
    (all) => {
      if (!isOver) begin(all);
    },
    () => {
      if (isOver) return;
      onFail();
      mine.isAwaited = true;
      sayHere(mine, sound.missing ?? MISSING);
    },
  );
  return {
    elapsed: () => (start === null ? 0 : Math.max(0, ctx.currentTime - start)),
    turn(id, isOn) {
      if (isOn) off.delete(id);
      else off.add(id);
      ways.get(id)?.turn(isOn);
    },
    fade(id, steps) {
      faded.set(id, steps);
      ways.get(id)?.fade(steps);
    },
    stop() {
      if (isOver) return;
      isOver = true;
      if (start === null) {
        mine.isAwaited = false;
        lacking.value = null;
        return level.disconnect();
      }
      const loud = level.gain.value;
      level.gain.cancelScheduledValues(ctx.currentTime);
      end(ctx.currentTime + FADE, loud);
      window.setTimeout(() => level.disconnect(), 100);
    },
  };
}
