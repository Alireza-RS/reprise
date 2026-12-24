import { describe, expect, it } from 'vitest';
import { bell } from './helpers/listener';
import { madeUp, record, through } from './helpers/records';
import { dice } from '../src/engine/random';
import { SHORTEST, songsOn } from '../src/engine/listen/side';
import { SLICES, SoundMeter } from '../src/engine/listen/sound';

interface Told {
  /** Seconds of each song, and of the silence after it. */
  songs: readonly [seconds: number, gap: number][];
  before?: number;
  /** How loud the music is, and the hiss between the songs, in decibels. */
  music?: number;
  hiss?: number;
  /** Seconds over which each song dies away. */
  fade?: number;
  /** A pause in the middle of the first song, in seconds. */
  pause?: number;
  specks?: number;
}

/** How loud the slices of a side are that was never pressed. */
function side(seed: number, told: Told): { loud: Float32Array; begins: number[]; ends: number[] } {
  const { songs, before = 3, music = -22, hiss = -52, fade = 0, pause = 0, specks = 0 } = told;
  const roll = dice(seed);
  const db: number[] = [];
  const add = (seconds: number, of: (t: number) => number) => {
    for (let i = 0; i < seconds * SLICES; i += 1) db.push(of(i / SLICES));
  };
  const [begins, ends]: [number[], number[]] = [[], []];
  add(before, () => hiss);
  songs.forEach(([seconds, gap], n) => {
    begins.push(db.length / SLICES);
    let swell = 0;
    add(seconds, (t) => {
      if (Math.round(t * SLICES) % 40 === 0) swell = bell(roll) * 3;
      const isPaused = pause > 0 && n === 0 && Math.abs(t - seconds / 2) < pause / 2;
      const left = seconds - t;
      return isPaused ? hiss + 6 : music + swell - (left < fade ? (1 - left / fade) * 30 : 0);
    });
    ends.push(db.length / SLICES);
    add(gap, () => hiss);
  });
  const loud = Float32Array.from(db, (x) => 10 ** ((x + bell(roll)) / 20));
  for (let i = 0; i < loud.length; i += 1) if (roll() < specks / SLICES) loud[i] = 0.05;
  return { loud, begins, ends };
}

const SIX = [
  [150, 2.5],
  [95, 1.8],
  [204, 3],
  [61, 2],
  [178, 2.2],
  [133, 8],
] as const satisfies Told['songs'];

function expectSongs(told: Told, seed = 1, early = 0.4, late = 0.4) {
  const { loud, begins, ends } = side(seed, told);
  const found = songsOn(loud, SLICES, told.songs.length);
  expect(found, JSON.stringify(told)).not.toBeNull();
  expect(found!.songs).toHaveLength(told.songs.length);
  found!.songs.forEach(({ from, to }, i) => {
    expect(Math.abs(from - begins[i]!), `song ${i + 1} begins`).toBeLessThan(0.4);
    expect(to - ends[i]!, `song ${i + 1} ends`).toBeGreaterThan(-early);
    expect(to - ends[i]!, `song ${i + 1} ends`).toBeLessThan(late);
  });
  return found!;
}

describe('one song after another on a side', () => {
  it('finds each of them, through hiss, crackle and songs that die away', () => {
    expect(expectSongs({ songs: SIX }).depth).toBeGreaterThan(25);
    expectSongs({ songs: SIX, specks: 8 }, 2);
    // A song that dies away is over a little before its last whisper.
    expectSongs({ songs: SIX, fade: 6 }, 3, 3.5);
    // In a loud room the gaps are shallow.
    expect(expectSongs({ songs: SIX, hiss: -38 }, 4).depth).toBeLessThan(20);
    expectSongs({ songs: SIX, before: 0 }, 5);
  });

  it('is not misled by a pause inside a song, as long as the gaps are quieter', () => {
    expectSongs({ songs: SIX, pause: 2 }, 6);
  });

  it('knows how many there have to be, and says so when it does not find them', () => {
    const { loud } = side(1, { songs: SIX });
    expect(songsOn(loud, SLICES, 7)).toBeNull();
    // Fewer than there are: the clearest gaps, and no song shorter than it may be.
    const five = songsOn(loud, SLICES, 5)!;
    expect(five.songs).toHaveLength(5);
    for (const { from, to } of five.songs) expect(to - from).toBeGreaterThan(SHORTEST - 2);
    // No gaps at all.
    const one = side(1, { songs: [[300, 0]], before: 0 });
    expect(songsOn(one.loud, SLICES, 2)).toBeNull();
    expect(songsOn(one.loud, SLICES, 1)!.songs).toEqual([{ from: 0, to: 300 }]);
    // Loud from the first moment to the last, without a breath.
    const drone = new Float32Array(100 * SLICES).fill(0.1);
    expect(songsOn(drone, SLICES, 1)).toEqual({ songs: [{ from: 0, to: 100 }], depth: null });
    expect(songsOn(drone, SLICES, 2)).toBeNull();
  });

  it('takes no short opening for a song, however long the needle ran before it', () => {
    // Forty seconds of nothing, twenty of music, and the deepest silence of all right after that.
    const parts = [
      [40, 0.0005],
      [20, 0.1],
      [2, 0.0005],
      [100, 0.1],
      [2, 0.002],
      [90, 0.1],
      [5, 0.0005],
    ] as const;
    const loud = Float32Array.from(
      parts.flatMap(([seconds, level]) => new Array<number>(seconds * SLICES).fill(level)),
    );
    expect(songsOn(loud, SLICES, 2)!.songs).toEqual([
      { from: 40, to: 162 },
      { from: 164, to: 254 },
    ]);
  });

  it('finds one song between two silences', () => {
    const { songs, depth } = expectSongs({ songs: [[80, 5]] });
    expect(depth).toBeNull();
    expect(songs[0]!.from).toBeCloseTo(3, 0);
  });

  it('is not misled by a microphone that gives nothing at all when it is quiet, or by a long quiet end', () => {
    const { loud, begins, ends } = side(7, { songs: SIX });
    const silent = 20 * SLICES;
    const longer = new Float32Array(silent + loud.length + 400 * SLICES).fill(0.0025);
    longer.fill(0, 0, silent);
    longer.set(loud, silent);
    const { songs } = songsOn(longer, SLICES, 6)!;
    songs.forEach(({ from, to }, i) => {
      expect(Math.abs(from - 20 - begins[i]!)).toBeLessThan(0.4);
      expect(Math.abs(to - 20 - ends[i]!)).toBeLessThan(0.4);
    });
    // One short song with a much longer silence around it.
    const one = side(8, { songs: [[60, 200]], before: 30 });
    const [song] = songsOn(one.loud, SLICES, 1)!.songs;
    expect(song!.from).toBeCloseTo(30, 0);
    expect(song!.to).toBeCloseTo(90, 0);
  });

  it('hears nothing where nothing plays', () => {
    expect(songsOn(new Float32Array(0), SLICES, 1)).toBeNull();
    expect(songsOn(new Float32Array(60 * SLICES).fill(0.0001), SLICES, 1)).toBeNull();
    expect(songsOn(new Float32Array(200 * SLICES).fill(0.0001), SLICES, 3)).toBeNull();
  });

  it('cuts a side that was heard through a room', { timeout: 30_000 }, () => {
    const rate = 22_050;
    const roll = dice(9);
    const meter = new SoundMeter(rate);
    const silence = (seconds: number) =>
      through(
        'room',
        Float32Array.from({ length: seconds * rate }, () => 0.004 * (roll() * 2 - 1)),
        rate,
        roll,
      );
    const begins: number[] = [];
    let at = 0;
    const play = (sound: Float32Array) => {
      meter.push(sound);
      at += sound.length / rate;
    };
    play(silence(2));
    for (const [seed, seconds] of [
      [31, 58],
      [32, 50],
      [33, 64],
    ] as const) {
      begins.push(at);
      play(record(madeUp(seed, { through: 'room' }), seconds, rate, seed));
      play(silence(2));
    }
    const found = songsOn(meter.loud, SLICES, 3)!;
    // The first note comes a little after the needle has reached the song.
    found.songs.forEach(({ from }, i) => {
      expect(from - begins[i]!).toBeGreaterThan(-0.3);
      expect(from - begins[i]!).toBeLessThan(1.3);
    });
    expect(found.songs[2]!.to).toBeGreaterThan(begins[2]! + 60);
  });
});
