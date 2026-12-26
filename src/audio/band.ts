// The small band as sound (see engine/charts/band). Each stroke is a recording
// that is started at its moment, run faster or slower to be the note that is
// wanted.

import { PLAYERS, type Player, type Stroke } from '../engine/charts/band';
import { readKit, speedFor, type SoundName } from '../engine/charts/kit';
import { inflate } from '../engine/files/zip';
import {
  audio,
  endOwnSounds,
  noteOwnSound,
  output,
  playSequence,
  type Sequence,
  type SequenceEvent,
} from './engine';
import type { Lanes } from './lanes';

/** How high each recorded note was measured to be. */
const BASS = { name: 'bass', midi: 33.93 } as const;
const PIANO = [
  { name: 'rhodes3', midi: 50.04 },
  { name: 'rhodes4', midi: 62.05 },
] as const;
/** From here up the higher one of the two is nearer. */
const HIGHER = 57;

/** How loud each of them is beside the others, and how far to the side it stands. */
const MIX: Record<Stroke['sound'], { gain: number; side: number }> = {
  kick: { gain: 0.8, side: 0 },
  snare: { gain: 0.5, side: 0.05 },
  hat: { gain: 0.34, side: 0.25 },
  open: { gain: 0.24, side: 0.25 },
  bass: { gain: 0.95, side: 0 },
  piano: { gain: 0.3, side: -0.15 },
};
/** How long a note takes to fade once it is let go, in seconds. */
const FADES = { bass: 0.06, piano: 0.16 };
/** How loud all of them are together, next to everything else that sounds. */
const LOUD = 0.74;

let buffers: Promise<ReadonlyMap<SoundName, AudioBuffer>> | null = null;

/** The recordings, unpacked when the band is first wanted. */
function theBuffers(): Promise<ReadonlyMap<SoundName, AudioBuffer>> {
  buffers ??= import('../../borrowed/drums/sounds.bin?packed').then(async ({ default: packed }) => {
    const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
    const kit = readKit(await inflate(bytes, 'deflate-raw', 'sounds'));
    return new Map(
      Array.from(kit, ([name, { rate, samples }]) => {
        const buffer = audio().createBuffer(1, samples.length, rate);
        buffer.getChannelData(0).set(samples);
        return [name, buffer];
      }),
    );
  });
  // (A web page fetches them from its own site, which can fail. Then the next time tries again.)
  buffers.catch(() => (buffers = null));
  return buffers;
}

/** The way from the band to the loudspeaker: at its end something that keeps the peaks down, as on every mixing desk. */
function desk(): { into: AudioNode; all: GainNode } {
  const ctx = audio();
  const into = ctx.createDynamicsCompressor();
  into.threshold.value = -14;
  into.ratio.value = 3;
  into.attack.value = 0.004;
  into.release.value = 0.16;
  const all = ctx.createGain();
  all.gain.value = LOUD;
  into.connect(all).connect(output());
  return { into, all };
}

/** Plays one stroke of theirs. `eighth` is how long an eighth note is, in seconds. */
function strike(
  sounds: ReadonlyMap<SoundName, AudioBuffer>,
  { sound, midi, long, loud }: Stroke,
  eighth: number,
  when: number,
  into: AudioNode,
): void {
  const ctx = audio();
  const near = sound === 'bass' ? BASS : sound === 'piano' ? PIANO[midi < HIGHER ? 0 : 1] : null;
  const source = ctx.createBufferSource();
  source.buffer = sounds.get(near ? near.name : (sound as SoundName))!;
  if (near) source.playbackRate.value = speedFor(midi - near.midi);
  source.start(when);
  const { gain, side } = MIX[sound];
  const level = ctx.createGain();
  const full = gain * loud;
  level.gain.setValueAtTime(full, when);
  if (sound === 'bass' || sound === 'piano' || sound === 'open') {
    const fade = sound === 'open' ? 0.03 : FADES[sound];
    const until = when + long * eighth;
    level.gain.setValueAtTime(full, Math.max(when, until - fade));
    level.gain.linearRampToValueAtTime(0, until + fade);
    source.stop(until + fade + 0.02);
  }
  const place = ctx.createStereoPanner();
  place.pan.value = side;
  source.connect(level).connect(place).connect(into);
}

/** What the band has to play as things to be played in their turn, each of the three in a lane of its own. */
const eventsOf = (
  sounds: () => ReadonlyMap<SoundName, AudioBuffer>,
  strokes: readonly Stroke[],
  eighth: number,
): SequenceEvent[] =>
  strokes.map((stroke) => ({
    at: stroke.at * eighth,
    dur: stroke.long * eighth,
    midi: [],
    lane: PLAYERS.indexOf(stroke.by),
    play: (when, into) => strike(sounds(), stroke, eighth, when, into),
  }));

/** The band as the players of a whole piece (see lanes.ts). */
export function bandLanes(strokes: readonly Stroke[], eighth: number, seconds: number): Lanes {
  let sounds: ReadonlyMap<SoundName, AudioBuffer> = new Map();
  return {
    events: eventsOf(() => sounds, strokes, eighth),
    laneOf: new Map(PLAYERS.map((player, lane) => [player, lane])),
    seconds,
    whenReady: (_, begin, onFail) => {
      let playing: Sequence | null = null;
      let isOver = false;
      theBuffers().then((all) => {
        sounds = all;
        if (!isOver) playing = begin();
      }, onFail);
      return {
        stop() {
          isOver = true;
          playing?.stop();
        },
      };
    },
    into: () => desk().into,
  };
}

export interface Band {
  /** Audio-clock time of the moment `from`, in seconds. */
  readonly start: number;
  /** Lets one of them rest, or play again, while the others go on. */
  rest(player: Player, isResting: boolean): void;
  stop(): void;
}

/** Plays what the band has to play, beginning at some place in the song. */
export async function playBand(
  strokes: readonly Stroke[],
  how: {
    /** In eighth notes: where to begin, and where to stop. */
    from: number;
    to: number;
    /** How long an eighth note is, in seconds. */
    eighth: number;
    /** Seconds until it begins: time for a count. */
    startIn?: number;
    onEnd: () => void;
  },
): Promise<Band> {
  const { from, to, eighth, startIn = 0.12 } = how;
  const sounds = await theBuffers();
  const ctx = audio();
  const start = ctx.currentTime + startIn;
  const { into, all } = desk();
  const its = strokes.filter(({ at }) => at >= from - 1e-6 && at < to);
  const playing = playSequence(
    eventsOf(() => sounds, its, eighth).map((event) => ({
      ...event,
      at: event.at - from * eighth,
    })),
    { startAt: start, target: into },
  );
  noteOwnSound(null, start, start + (to - from) * eighth, all);
  const timer = window.setTimeout(how.onEnd, (startIn + (to - from) * eighth) * 1000 + 80);
  let isOn = true;
  return {
    start,
    rest: (player, isResting) => playing.turn(PLAYERS.indexOf(player), !isResting),
    stop() {
      if (!isOn) return;
      isOn = false;
      window.clearTimeout(timer);
      playing.stop();
      endOwnSounds(all, ctx.currentTime + 0.03);
      window.setTimeout(() => all.disconnect(), 150);
    },
  };
}
