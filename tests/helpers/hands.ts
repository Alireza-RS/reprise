// Somebody who taps a whole song: first its beat, then every syllable of its
// verses. The music may change its speed on the way, as a band does, and
// between the verses there may be breaks.

import { clean, type Cut } from '../../src/engine/flow/snap';
import { dice } from '../../src/engine/random';

export interface Song {
  seed: number;
  bars: number;
  bpm?: number;
  cut?: Cut;
  /** How far the speed walks away in a minute, in per cent: two times out of three it is no further. */
  wanders?: number;
  /** After every sixteen bars come eight without a syllable. Is the beat tapped in them? */
  breaks?: 'silent' | 'tapped';
  /** Before this bar the music stands still for so many beats, and from there on each takes so many per cent longer. */
  turn?: { bar: number; stands?: number; longer?: number };
  /** Beats tapped before the first verse, and after the last one. */
  beats?: number;
  after?: number;
  /** How unsteady the hand is on beats and on syllables, in milliseconds. */
  onBeats?: number;
  onSyllables?: number;
}

/** One number from a bell curve. */
const bell = (roll: () => number) =>
  Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());

export function tapSong(song: Song) {
  const { seed, bars, bpm = 74 + (seed % 7) * 5, cut = 4, wanders = 0, breaks, turn } = song;
  const { beats = 16, after = 0, onBeats = 20, onSyllables = 28 } = song;
  const roll = dice(seed);
  const beat = 60_000 / bpm;
  const first = Math.ceil((beats + 4) / 4);
  /** When each beat of the music comes. */
  const music = [5000];
  let speed = 1;
  for (let k = 0; k < (first + bars) * 4 + after + 8; k += 1) {
    speed += (wanders / 100) * Math.sqrt(beat / 60_000) * bell(roll);
    // Beat k is where the bar begins: it comes later by as long as the music stands still.
    const isTurn = turn && k === (first + turn.bar) * 4;
    if (isTurn) music[k]! += beat * (turn.stands ?? 0);
    if (isTurn) speed *= 1 + (turn.longer ?? 0) / 100;
    music.push(music[k]! + beat * speed);
  }
  const moment = (k: number) => {
    const whole = Math.floor(k);
    return music[whole]! + (k - whole) * (music[whole + 1]! - music[whole]!);
  };
  // A hand that is late stays late for a while.
  let lag = 0;
  const onBeat = (k: number) => {
    lag = 0.5 * lag + Math.sqrt(0.75) * onBeats * bell(roll);
    return moment(k) + lag;
  };
  const beatTaps = Array.from({ length: beats }, (_, k) => onBeat(k));
  const usual = 20 + 15 * bell(roll);
  let late = usual;
  const slots: number[] = [];
  const taps: number[] = [];
  for (let bar = first; bar < first + bars; bar += 1) {
    if (breaks && (bar - first) % 24 >= 16) {
      if (breaks === 'tapped') for (let k = 0; k < 4; k += 1) beatTaps.push(onBeat(4 * bar + k));
      continue;
    }
    for (let s = 0; s < 4 * cut; s += 1) {
      if (roll() >= 0.6) continue;
      late = usual + 0.95 * (late - usual) + 1.5 * bell(roll);
      slots.push(4 * cut * bar + s);
      taps.push(moment(4 * bar + s / cut) + late + onSyllables * bell(roll));
    }
  }
  for (let k = 1; k <= after; k += 1) beatTaps.push(onBeat((first + bars) * 4 + k));
  return { beatTaps, taps: clean(taps), slots, moment, cut };
}
