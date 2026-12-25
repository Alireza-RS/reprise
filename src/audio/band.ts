// The small band as sound (see engine/charts/band). It plays with the same
// recordings as the beats do. Each stroke is a recording that is started at its
// moment, run faster or slower to be the note that is wanted.

import { PLAYERS, type Player, type Stroke } from '../engine/charts/band';
import { speedFor, type Kit, type SoundName } from '../engine/flow/kit';
import { theKit } from './beats';
import { audio, endOwnSounds, noteOwnSound, output, playSequence, type Sequence } from './engine';

/** How high each recorded note was measured to be. */
const BASS = { name: 'bass', midi: 33.78 } as const;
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

let buffers: Map<SoundName, AudioBuffer> | null = null;

async function theBuffers(): Promise<Map<SoundName, AudioBuffer>> {
  if (buffers) return buffers;
  const kit: Kit = await theKit();
  const made = new Map<SoundName, AudioBuffer>();
  for (const name of ['kick', 'snare', 'hat', 'open', 'bass', 'rhodes3', 'rhodes4'] as const) {
    const { rate, samples } = kit[name];
    const buffer = audio().createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    made.set(name, buffer);
  }
  buffers = made;
  return made;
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
  // One way out for each of them, and at the end something that keeps the peaks down, as on every mixing desk.
  const desk = ctx.createDynamicsCompressor();
  desk.threshold.value = -14;
  desk.ratio.value = 3;
  desk.attack.value = 0.004;
  desk.release.value = 0.16;
  const all = ctx.createGain();
  all.gain.value = LOUD;
  desk.connect(all).connect(output());
  const ways = new Map(
    PLAYERS.map((player) => {
      const gain = ctx.createGain();
      gain.connect(desk);
      return [player, gain] as const;
    }),
  );
  const play = ({ sound, by, midi, long, loud }: Stroke, when: number, into: AudioNode) => {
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
  };
  // Each player's strokes go through a tap of their own, which is closed when all of it is stopped.
  const taps: Sequence[] = PLAYERS.map((player) => {
    const its = strokes.filter(({ by, at }) => by === player && at >= from - 1e-6 && at < to);
    return playSequence(
      its.map((stroke) => ({
        at: (stroke.at - from) * eighth,
        dur: stroke.long * eighth,
        midi: [],
        play: (when, into) => play(stroke, when, into),
      })),
      { startAt: start, target: ways.get(player)! },
    );
  });
  noteOwnSound(null, start, start + (to - from) * eighth, all);
  const timer = window.setTimeout(how.onEnd, (startIn + (to - from) * eighth) * 1000 + 80);
  let isOn = true;
  return {
    start,
    rest(player, isResting) {
      const { gain } = ways.get(player)!;
      gain.setTargetAtTime(isResting ? 0 : 1, ctx.currentTime, 0.02);
    },
    stop() {
      if (!isOn) return;
      isOn = false;
      window.clearTimeout(timer);
      for (const tap of taps) tap.stop();
      endOwnSounds(all, ctx.currentTime + 0.03);
      window.setTimeout(() => all.disconnect(), 150);
    },
  };
}
