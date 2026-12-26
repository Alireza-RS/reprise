// Sound that the tests make up for themselves, so that none of them needs a recording of anybody's.

import type { Flow } from '../src/engine/beats/flows';
import { dice } from '../src/engine/random';
import type { Tracks } from '../src/engine/tracks/tracks';

/**
 * Eight bars of a beat: a bass drum on one and three, a snare of hiss on two
 * and four, and a hi-hat on every eighth. The file is exactly its bars.
 */
export function madeUpBeat(bpm: number, rate = 22_050): Float32Array {
  const beat = 60 / bpm;
  const sound = new Float32Array(Math.round(32 * beat * rate));
  const roll = dice(7);
  const put = (at: number, long: number, of: (t: number) => number) => {
    const from = Math.round(at * rate);
    for (let k = 0; k < long * rate && from + k < sound.length; k += 1)
      sound[from + k]! += of(k / rate);
  };
  for (let k = 0; k < 32; k += 1) {
    if (k % 2 === 0)
      put(k * beat, 0.16, (t) => 0.8 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 22));
    else put(k * beat, 0.1, (t) => 0.5 * (roll() * 2 - 1) * Math.exp(-t * 35));
    for (const half of [0, 0.5])
      put((k + half) * beat, 0.02, (t) => 0.12 * (roll() * 2 - 1) * Math.exp(-t * 200));
  }
  return sound;
}

/** A verse as the record of an earlier version keeps it: so many bars, with nine or ten syllables in each. */
export function madeUpFlow(bars: number, more: Partial<Flow> = {}): Flow {
  const places = [
    [0, 2, 3, 5, 6, 8, 9, 10, 12, 14],
    [0, 2, 3, 5, 6, 8, 10, 12, 14],
  ];
  const syllables = Array.from({ length: bars }, (_, bar) =>
    places[bar % 2]!.map((place) => ({
      slot: 16 * bar + place,
      ...(place % 4 === 0 ? { stress: true as const } : {}),
      ...(place === 12 ? { rhyme: 'AB'[bar % 2]! } : {}),
    })),
  ).flat();
  return {
    title: 'Night bus',
    artist: 'Nobody Inparticular',
    words: syllables.map((_, i) => (i % 7 === 3 ? 'win-dow' : 'glass')).join(' '),
    bpm: 96,
    cut: 4,
    bars,
    syllables,
    made: Date.UTC(2026, 11, 20),
    ...more,
  };
}

/** A song in as many separate sound files as a studio may give, as the record keeps it. The files themselves are not there. */
export function madeUpTracks(): Tracks {
  const names = [
    ...['Lead Vocal', 'Backing Vocals', 'Baritone Saxophone', 'Brass Section', 'Electric Guitar'],
    ...['Piano', 'Pitched Percussion', 'Synth Bass', 'Drum Kit', 'Percussion', 'Click'],
  ];
  const loud = '0a_VLEA730'.repeat(150);
  return {
    title: 'Night bus',
    seconds: 120,
    level: 0.5,
    added: Date.UTC(2026, 11, 20),
    bars: Array.from({ length: 40 }, (_, i) => [2 + 2.9 * i, 4]),
    tracks: names.map((name, i) => ({
      name,
      file: `sound-${i}`,
      bytes: 5.4e6,
      seconds: 120,
      loud,
    })),
  };
}
