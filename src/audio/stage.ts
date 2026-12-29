// Where a whole piece is played. Many keys struck at once can add up to more
// than a sound card takes, and what goes over is cut off, which crackles. So a
// piece passes a hand on the desk that does nothing at all until such a moment
// comes, and then holds that moment back. Nothing else is done to the sound.
//
// Until 1.6.1 there was more here: a room made of noise, which left a haze for
// a second after every note, and a hand that also turned everything quiet up,
// the haze with it. A learner heard that as noise, and it is gone. An orchestra
// is another matter: it plays in a hall, and one that does not sounds as if
// everybody sat in a cupboard. So it has one, which can be switched off.

import { audio, output } from './engine';
import { hallOf } from './hall';

/** How much of its loudness a piece keeps, so that the hand is hardly ever needed. */
const ROOM_TO_SPARE = 0.85;
/** From here on, in decibels under the most there is, the hand holds back: twenty parts become one. */
const HOLDS_FROM = -2;
const RATIO = 20;

/**
 * A browser's own hand makes up for what it holds back by turning everything up
 * a little: by six tenths of what the loudest sound there can be loses. This
 * takes it off again, so that a quiet note leaves as loud as it came.
 */
export const madeUp = (from = HOLDS_FROM, ratio = RATIO): number =>
  10 ** ((-from * (1 - 1 / ratio) * 0.6) / 20);

let made: { ctx: BaseAudioContext; into: GainNode } | null = null;

/** Where the notes of a whole piece go. */
export function stage(): AudioNode {
  const ctx = audio();
  if (made?.ctx === ctx) return made.into;
  const into = ctx.createGain();
  into.gain.value = ROOM_TO_SPARE;
  const desk = ctx.createDynamicsCompressor();
  desk.threshold.value = HOLDS_FROM;
  desk.knee.value = 0;
  desk.ratio.value = RATIO;
  desk.attack.value = 0.001;
  desk.release.value = 0.12;
  const even = ctx.createGain();
  even.gain.value = 1 / madeUp();
  into.connect(desk).connect(even).connect(output());
  made = { ctx, into };
  return into;
}

/**
 * Beside drums everybody else steps back a little, as in any band: a kick and
 * a chord that fall on the same beat then still fit under what a sound card
 * takes, and the hand on the desk has nothing to do. Measured on a plain
 * groove under a plain piano phrase (kick, snare and hi-hat; a tune over
 * chords), the drums then stand about 3 units of loudness under the piano.
 */
export const BESIDE_DRUMS = 0.71;

let band: { ctx: BaseAudioContext; into: GainNode } | null = null;

/** Where the notes of a piece with drums go. */
export function stageWithDrums(): AudioNode {
  const ctx = audio();
  if (band?.ctx === ctx) return band.into;
  const into = ctx.createGain();
  into.gain.value = BESIDE_DRUMS;
  into.connect(stage());
  band = { ctx, into };
  return into;
}

/** Everybody has a seat and a loudness of their own there. This makes all of them together as loud as a piece for the piano. */
export const MANY = 1.4;
/** How loud the hall is beside the players themselves, in decibels. */
const HALL = 10 ** (-4 / 20);
/** So much of what reaches the walls is all of the sound together, and the rest comes from the side on which it is played. */
const TOGETHER = 0.65;

interface Hall {
  ctx: BaseAudioContext;
  /** Where somebody is heard by its walls, and by nobody else. */
  around: readonly AudioNode[];
  walls: GainNode;
}
let hall: Hall | null = null;
let isOpen = true;

/** Builds the hall, if it does not stand yet. That takes a fifth of a second. */
export function buildHall(): Hall {
  const ctx = audio();
  if (hall?.ctx === ctx) return hall;
  const answer = ctx.createConvolver();
  answer.normalize = false;
  const ears = hallOf(ctx.sampleRate);
  const clap = ctx.createBuffer(2, ears[0].length, ctx.sampleRate);
  ears.forEach((ear, side) => clap.copyToChannel(ear, side));
  answer.buffer = clap;
  const [middle, sides, walls] = [ctx.createGain(), ctx.createGain(), ctx.createGain()];
  middle.channelCount = 1;
  middle.channelCountMode = 'explicit';
  middle.gain.value = TOGETHER;
  sides.gain.value = 1 - TOGETHER;
  walls.gain.value = isOpen ? HALL : 0;
  for (const way of [middle, sides]) way.connect(answer);
  answer.connect(walls).connect(stage());
  hall = { ctx, around: [middle, sides], walls };
  return hall;
}

/** The way to the walls alone, for whoever is so many times as loud on the stage itself. */
export function wallsAt(times: number): AudioNode {
  const { ctx, around } = buildHall();
  const into = ctx.createGain();
  into.gain.value = times;
  for (const way of around) into.connect(way);
  return into;
}

let many: { ctx: BaseAudioContext; into: AudioNode } | null = null;

/** Where the notes of an orchestra go. */
export function stageInHall(): AudioNode {
  const ctx = audio();
  if (many?.ctx === ctx) return many.into;
  const into = wallsAt(MANY);
  into.connect(stage());
  many = { ctx, into };
  return into;
}

/** Whether an orchestra is heard in its hall: at once, also while it plays. */
export function openHall(isIt: boolean): void {
  isOpen = isIt;
  hall?.walls.gain.setTargetAtTime(isIt ? HALL : 0, hall.ctx.currentTime, 0.03);
}
