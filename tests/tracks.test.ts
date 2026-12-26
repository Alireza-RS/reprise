// A song in separate sound files: what its files tell by their names, by their
// click, and where they can be taken apart.

import { describe, expect, it } from 'vitest';
import { headOfWave } from '../src/engine/dsp/wave';
import { barsOfClick, speedOf } from '../src/engine/tracks/click';
import { apartMp3, apartWav, STRETCH } from '../src/engine/tracks/cut';
import { barsOf, hasNotes, inScoreOrder, namesFrom, soundsIn } from '../src/engine/tracks/tracks';

describe('names', () => {
  it('takes what the files have in common for the song, and the rest for its parts', () => {
    // As a shop names them, as a studio does, and as somebody may who has only written down who plays.
    expect(
      namesFrom([
        'Nobody_Night_Bus(Click_Custom_Backing_Track).mp3',
        'Nobody_Night_Bus(Drum_Kit_Custom_Backing_Track-2).mp3',
        'Nobody_Night_Bus(Pitched_Percussion_Custom_Backing_Track).mp3',
      ]),
    ).toEqual({ title: 'Nobody Night Bus', parts: ['Click', 'Drum Kit', 'Pitched Percussion'] });
    expect(namesFrom(['01 Drums - Slow hands.wav', '02 808 Bass - Slow hands.wav'])).toEqual({
      title: 'Slow hands',
      parts: ['Drums', '808 Bass'],
    });
    expect(namesFrom(['electric guitar.flac', 'bass guitar.flac', 'Vocals (lead).flac'])).toEqual({
      title: '',
      parts: ['Electric guitar', 'Bass guitar', 'Vocals (lead)'],
    });
  });

  it('puts them in the order of a score, and knows who has notes', () => {
    const names = ['Click', 'Drum Kit', 'Synth Bass', 'Piano', 'Backing Vocals', 'Lead Vocal'];
    const more = ['Sound Effects', 'Strings', 'Baritone Saxophone', 'Flute', 'Electric Guitar'];
    const all = [...names, ...more, 'Pitched Percussion', 'Percussion'];
    const inOrder = inScoreOrder(all).map((i) => all[i]!);
    expect(inOrder).toEqual([
      ...['Lead Vocal', 'Backing Vocals', 'Flute', 'Baritone Saxophone', 'Strings'],
      ...['Electric Guitar', 'Piano', 'Pitched Percussion', 'Synth Bass'],
      ...['Drum Kit', 'Percussion', 'Sound Effects', 'Click'],
    ]);
    expect(inOrder.filter(hasNotes)).toEqual(inOrder.slice(0, 9));
  });
});

it('sees one sound after another, also where the next grows out of the last', () => {
  const spots = soundsIn([0, 0, 1, 0.6, 0.3, 0.9, 0.5, 0.4, 0.42, 0.02, 0, 0.5, 0.5], 0.5);
  expect(spots.map(({ at, dur }) => [at, dur])).toEqual([
    [1, 1],
    [2, 2.5],
    [5.5, 1],
  ]);
});

describe('the click', () => {
  const HZ = 24_000;
  /** Strokes at some moments, those on the one higher or louder than the others. */
  const struck = (strokes: readonly (readonly [at: number, high: number, loud: number])[]) => {
    const samples = new Float32Array(HZ * (strokes.at(-1)![0] + 1));
    for (const [at, high, loud] of strokes)
      for (let i = 0; i < 0.03 * HZ; i += 1)
        samples[Math.round(at * HZ) + i] = loud * Math.sin((2 * Math.PI * high * i) / HZ);
    return samples;
  };

  it('tells the bars where the tempo moves, by the higher stroke, by the louder one, or by fours', () => {
    // Eight bars of three beats that get slower, from 100 a minute to about 92.
    const beats = [0.5];
    for (let i = 1; i < 24; i += 1) beats.push(beats[i - 1]! + 0.6 + 0.002 * i);
    const [higher, louder] = [
      beats.map((at, i) => [at, i % 3 === 0 ? 1600 : 1000, 0.5] as const),
      beats.map((at, i) => [at, 1000, i % 3 === 0 ? 0.8 : 0.4] as const),
    ];
    for (const strokes of [higher, louder]) {
      const bars = barsOfClick(struck(strokes), HZ)!;
      expect(bars.map(([, count]) => count)).toEqual(Array(8).fill(3));
      for (const [i, [at]] of bars.entries()) expect(at).toBeCloseTo(beats[3 * i]!, 2);
      const { bpm, from, to } = speedOf(bars);
      expect([from, bpm, to].map(Math.round)).toEqual([94, 96, 99]);
      // What lies before the first of them is seen too, as no bar of its own.
      expect(barsOf({ bars, seconds: 20 }).slice(0, 2)).toEqual([
        { at: 0, beats: 1, number: 0 },
        { at: bars[0]![0], beats: 3, number: 1 },
      ]);
    }
    const alike = barsOfClick(struck(beats.map((at) => [at, 1000, 0.5])), HZ)!;
    expect(alike.map(([, count]) => count)).toEqual(Array(6).fill(4));
    expect(barsOfClick(new Float32Array(HZ), HZ)).toBeNull();
  });
});

describe('where a file can be taken apart', () => {
  /** An MP3 file of made-up frames without sound in them: 128,000 bits a second, 44,100 samples. */
  function mp3(frames: number, said?: { before: number; behind: number }): Uint8Array {
    const bytes = [...Buffer.from('ID3'), 4, 0, 0, 0, 0, 0, 5, 0xff, 0xfb, 0x90, 0, 0];
    const begin = (isLonger: boolean) => {
      const frame = new Uint8Array(isLonger ? 418 : 417);
      frame.set([0xff, 0xfb, isLonger ? 0x92 : 0x90, 0]);
      return frame;
    };
    if (said) {
      const { before, behind } = said;
      const first = begin(false);
      first.set(Buffer.from('Info'), 36);
      first.set([before >> 4, ((before & 15) << 4) | (behind >> 8), behind & 255], 44 + 21);
      bytes.push(...first);
    }
    for (let i = 0; i < frames; i += 1) bytes.push(...begin(i % 2 === 1));
    return Uint8Array.from([...bytes, ...Buffer.from('TAG'.padEnd(128))]);
  }

  it('takes an MP3 file apart where the samples of every sound card fall together', () => {
    const FRAMES = 1000;
    const bytes = mp3(FRAMES, { before: 576, behind: 1000 });
    const { seconds, cut } = apartMp3(bytes)!;
    const silence = 576 + 529;
    expect(seconds).toBeCloseTo((FRAMES * 1152 - silence - (1000 - 529)) / 44_100, 9);
    expect(cut.hz).toBe(44_100);
    expect(cut.at).toHaveLength(Math.ceil(seconds / STRETCH));
    const sound = 15 + 417;
    for (const [k, [from, to, lead]] of cut.at.entries()) {
      expect([...bytes.subarray(from, from + 2)]).toEqual([0xff, 0xfb]);
      // (Two frames have 835 bytes.)
      const frame = Math.round((from - sound) / 417.5);
      expect((frame * 1152 * 25) % 44_100).toBe(0);
      expect(frame * 1152 + lead).toBe(silence + Math.round(k * STRETCH * 44_100));
      if (k > 0) expect(lead).toBeGreaterThanOrEqual(12 * 1152);
      const isLast = k === cut.at.length - 1;
      expect(to).toBe(isLast ? bytes.length - 128 : to);
      if (!isLast) expect((to - from) / 417.5).toBeGreaterThan((lead + STRETCH * 44_100) / 1152);
    }
    // Without that first frame nothing is said of any silence.
    expect(apartMp3(mp3(100))!.seconds).toBeCloseTo((100 * 1152) / 44_100, 9);
    expect(apartMp3(new Uint8Array(5000))).toBeNull();
  });

  it('takes a WAV file apart anywhere, and leaves those that are packed', () => {
    const hz = 48_000;
    const all = 12 * hz * 6;
    const head = headOfWave({ form: 1, channels: 2, bits: 24 }, hz, all);
    const { seconds, cut } = apartWav(head, 44 + all)!;
    expect(seconds).toBe(12);
    const each = STRETCH * hz;
    expect(cut).toEqual({
      hz,
      wave: { form: 1, channels: 2, bits: 24 },
      at: [
        [44, 44 + 6 * (each + 3840), 0],
        [44 + 6 * (each - 3840), 44 + 6 * (2 * each + 3840), 3840],
        [44 + 6 * (2 * each - 3840), 44 + all, 3840],
      ],
    });
    head[20] = 2;
    expect(apartWav(head, 44 + all)).toBeNull();
    expect(apartWav(new Uint8Array(100), 100)).toBeNull();
  });
});
