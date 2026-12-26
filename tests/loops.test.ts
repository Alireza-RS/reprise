// The recorded beats: what the four that come with the app are, how one is
// turned to the speed of what is counted over it, and where on it a flow began.

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXAMPLE } from '../src/content/flows';
import { cutToBars, heardIn, shapeOf, type Begins } from '../src/engine/flow/findbeat';
import { beatUnder } from '../src/engine/flow/flow';
import {
  barOfLoop,
  bpmOfLoop,
  fileOfLoop,
  idOfOwn,
  isOwn,
  keptAs,
  loopOfFile,
  loopOfOwn,
  LOOPS,
  turned,
  type OwnBeat,
} from '../src/engine/flow/loops';

const called = (id: string) => LOOPS.find((one) => one.id === id)!;

describe('the beats that come with the app', () => {
  it('are four loops of eight bars, each with its file, and each as fast as it was written', () => {
    expect(LOOPS.map(({ id }) => id)).toEqual([
      'dark-trap',
      'hard-piano',
      'soul-sample',
      'skip-the-one',
    ]);
    for (const loop of LOOPS) {
      expect(loop.bars).toBe(8);
      expect(existsSync(`borrowed/beats/${loop.id}.mp3`)).toBe(true);
      expect(loopOfFile(fileOfLoop(loop.id))).toBe(loop);
      // The file holds a quarter of a second more on either side of the loop, for the decoder to settle in.
      const { whole } = (
        JSON.parse(readFileSync('borrowed/beats/beats.json', 'utf8')) as {
          id: string;
          whole: number;
        }[]
      ).find((one) => one.id === loop.id)!;
      expect(whole).toBeGreaterThan(loop.from + loop.long + 0.2);
    }
    expect(LOOPS.map((loop) => Number(bpmOfLoop(loop).toFixed(3)))).toEqual([70, 75, 73.075, 88]);
    expect(loopOfFile('violin')).toBeUndefined();
  });

  it('the example flow names the one that was written for it, and a name that nobody knows falls back on drums', () => {
    const known = (id: string) => LOOPS.some((one) => one.id === id);
    expect(beatUnder(EXAMPLE, known)).toBe('skip-the-one');
    expect(beatUnder({ beat: 'drill', bpm: 88 }, known)).toBe('drill');
    // A beat of a later version, or one of the learner's own that was removed.
    expect(beatUnder({ beat: 'own-gone', bpm: 88 }, known)).toBe(beatUnder({ bpm: 88 }));
    expect(beatUnder({ beat: 'skip-the-one', bpm: 88 })).toBe(beatUnder({ bpm: 88 }));
  });
});

describe('a recording under something that is counted at another speed', () => {
  const skip = called('skip-the-one');
  const soul = called('soul-sample');

  it('plays untouched where the speed is its own to a hair, and what is counted follows it', () => {
    // 88 was asked for, and the loop is 87.99998: nothing is retuned for that.
    expect(turned(skip, 88)).toEqual({ rate: 1, bpm: bpmOfLoop(skip), bars: 8 });
    // A flow keeps its speed to a tenth: 73.1 for a verse that was rapped over 73.075.
    expect(turned(soul, 73.1)).toEqual({ rate: 1, bpm: bpmOfLoop(soul), bars: 8 });
  });

  it('is played faster or slower anywhere else, exactly as fast as was asked', () => {
    expect(turned(skip, 66)).toEqual({ rate: 66 / bpmOfLoop(skip), bpm: 66, bars: 8 });
    expect(turned(skip, 96).bpm).toBe(96);
    expect(turned(skip, 96).rate).toBeCloseTo(96 / 88, 6);
  });

  it('is counted in half or in double where that is nearer: the same music, with twice or half as many bars', () => {
    // A verse in double time over a slow beat.
    const trap = called('dark-trap');
    expect(turned(trap, 140)).toEqual({ rate: 1, bpm: 2 * bpmOfLoop(trap), bars: 16 });
    expect(turned(skip, 44)).toEqual({ rate: 1, bpm: bpmOfLoop(skip) / 2, bars: 4 });
    expect(turned(skip, 120).bars).toBe(8);
    expect(turned(skip, 130).bars).toBe(16);
  });
});

describe('a beat of the learner’s own', () => {
  const beat: OwnBeat = {
    title: 'Mine',
    file: 'abc',
    seconds: 185,
    bytes: 4_000_000,
    bpm: 92,
    first: 0.5,
    sure: 0.9,
    added: 1,
  };

  it('goes round from its first bar line to the last one before its end', () => {
    const loop = loopOfOwn('abc', beat);
    const bar = 240 / 92;
    expect(loop).toMatchObject({ id: 'own-abc', title: 'Mine', from: 0.5, own: true });
    expect(loop.bars).toBe(Math.floor(184.5 / bar));
    expect(loop.long).toBeCloseTo(loop.bars * bar, 9);
    expect(loop.from + loop.long).toBeLessThanOrEqual(185);
    expect(bpmOfLoop(loop)).toBeCloseTo(92, 9);
    expect(loop.unsure).toBeUndefined();
    expect([isOwn(loop.id), keptAs(loop.id), idOfOwn('abc'), isOwn('trap')]).toEqual([
      true,
      'abc',
      'own-abc',
      false,
    ]);
  });

  it('says so where no steady beat was found, until somebody has put the count right', () => {
    expect(loopOfOwn('abc', { ...beat, sure: 0.2 }).unsure).toBe(true);
    expect(loopOfOwn('abc', { ...beat, sure: 0.2, byHand: true }).unsure).toBeUndefined();
  });

  it('is its bars from the first sample to the last where it was cut to them', () => {
    // Eight bars at 100 are 19.2 seconds. The first stroke was heard five thousandths late.
    expect(cutToBars({ bpm: 100, first: 0.005, sure: 1 }, 19.2)).toEqual({
      bpm: 100,
      first: 0,
      sure: 1,
    });
    // A hair off the speed: the length of the file knows better.
    expect(cutToBars({ bpm: 100.02, first: 0.004, sure: 1 }, 19.2).bpm).toBeCloseTo(100, 9);
    // A song that begins after half a second, or ends in the middle of a bar, was not cut to its bars.
    const song = { bpm: 100, first: 0.5, sure: 1 };
    expect(cutToBars(song, 19.2)).toBe(song);
    const open = { bpm: 100, first: 0, sure: 1 };
    expect(cutToBars(open, 20.5)).toBe(open);
  });
});

describe('where on a loop a flow began', () => {
  const skip = called('skip-the-one');
  const bar = 240_000 / bpmOfLoop(skip);
  const flow = (tapped: number, slot: number, bpm = 88) => ({
    bpm,
    cut: 4 as const,
    syllables: [{ slot, off: 12 }],
    taken: { beat: { first: 0, ms: 60_000 / bpm, spread: 0, taps: 0, last: 0 }, taps: [tapped] },
  });

  it('is the bar of its round that the first bar of the flow lay on', () => {
    // The first syllable came on the third beat of the loop's third bar, a little late.
    expect(barOfLoop(skip, flow(2.5 * bar + 12, 8) as never)).toBe(2);
    // With an upbeat the flow's first bar is the one before.
    expect(barOfLoop(skip, flow(4 * bar - 0.25 * bar + 12, 12) as never)).toBe(3);
    // Round and round: the eleventh bar is the third again.
    expect(barOfLoop(skip, flow(10 * bar + 12, 0) as never)).toBe(2);
    // In double time there are sixteen bars to the round.
    expect(barOfLoop(skip, flow(10 * (bar / 2) + 12, 0, 176) as never)).toBe(10);
  });
});

describe('what the app shows of a sound', () => {
  it('a bar as it was heard: the strongest step of each line is 9', () => {
    // A stroke of something low on every one, and something sharp on every two and four, at 120.
    const slices = 200 * 16;
    const line = (on: readonly number[]) => {
      const out = new Float32Array(slices);
      for (let bar = 0; bar < 8; bar += 1) for (const beat of on) out[(bar * 4 + beat) * 100] = 1;
      return out;
    };
    const low = line([0]);
    const snare = line([1, 3]);
    const all = line([0, 1, 2, 3]);
    const begins: Begins = { all, low, mid: all, snare };
    const heard = heardIn(begins, { bpm: 120, first: 0 });
    expect(heard.low.join('')).toBe('9000000000000000');
    expect(heard.snare.join('')).toBe('0000900000009000');
    expect(heard.all.join('')).toBe('9000900090009000');
    // Counted a beat too late, the sharp stroke stands on the one: that is what the picture is for.
    expect(heardIn(begins, { bpm: 120, first: 0.5 }).snare.join('')).toBe('9000000090000000');
  });

  it('the whole of it: how loud from beginning to end', () => {
    const sound = new Float32Array(2400);
    sound.fill(0.5, 0, 1200);
    sound.fill(0.25, 1200);
    const shape = shapeOf(sound, 240);
    expect(shape).toHaveLength(240);
    expect([shape[0], shape[119], shape[120], shape[239]]).toEqual([99, 99, 50, 50]);
    expect(shapeOf(new Float32Array(100), 240)).toEqual(new Array(100).fill(0));
  });
});
