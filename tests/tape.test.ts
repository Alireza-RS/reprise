import { describe, expect, it } from 'vitest';
import { Tape } from '../src/engine/dsp/tape';

const tone = (hz: number, seconds: number, rate: number) =>
  Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
  );

async function read(blob: Blob) {
  const data = new DataView(await blob.arrayBuffer());
  const text = (at: number, n: number) =>
    String.fromCharCode(...Array.from({ length: n }, (_, i) => data.getUint8(at + i)));
  expect(text(0, 4) + text(8, 8) + text(36, 4)).toBe('RIFFWAVEfmt data');
  expect(data.getUint32(16, true)).toBe(16);
  // One channel, plain numbers, sixteen bits.
  expect([20, 22, 32, 34].map((at) => data.getUint16(at, true))).toEqual([1, 1, 2, 16]);
  const rate = data.getUint32(24, true);
  expect(data.getUint32(28, true)).toBe(rate * 2);
  const bytes = data.getUint32(40, true);
  expect(data.getUint32(4, true)).toBe(bytes + 36);
  expect(data.byteLength).toBe(bytes + 44);
  return {
    rate,
    samples: Array.from({ length: bytes / 2 }, (_, i) => data.getInt16(44 + i * 2, true) / 32_767),
  };
}

const strength = (samples: readonly number[]) =>
  Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);

describe('sound that is kept to be cut from', () => {
  it('cuts out the right piece, whatever sizes the sound came in', async () => {
    const tape = new Tape(48_000);
    const sound = new Float32Array(48_000 * 3);
    // Silence, then a tone from the first second to the second one, then silence.
    sound.set(tone(440, 1, 48_000), 48_000);
    for (let at = 0, size = 511; at < sound.length; at += size, size = size === 511 ? 512 : 511)
      tape.push(sound.subarray(at, at + size));
    expect(tape.seconds).toBeCloseTo(3, 2);
    const { rate, samples } = await read(tape.cut(1, 2));
    expect(rate).toBe(24_000);
    expect(samples).toHaveLength(24_000);
    expect(strength(samples)).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(strength((await read(tape.cut(0, 0.99))).samples)).toBeLessThan(0.001);
    expect(strength((await read(tape.cut(2.01, 3))).samples)).toBeLessThan(0.001);
    // A piece that runs over the end stops there, and one before the beginning starts there.
    expect((await read(tape.cut(2.5, 9))).samples).toHaveLength(12_000);
    expect((await read(tape.cut(-1, 0.5))).samples).toHaveLength(12_000);
    expect((await read(tape.cut(5, 6))).samples).toHaveLength(0);
  });

  it('leaves no seam where one piece ends and the next begins', async () => {
    const sound = tone(3000, 0.2, 48_000);
    const cutOf = async (sizes: readonly number[]) => {
      const tape = new Tape(48_000);
      for (let at = 0, i = 0; at < sound.length; i += 1) {
        tape.push(sound.subarray(at, at + sizes[i % sizes.length]!));
        at += sizes[i % sizes.length]!;
      }
      return (await read(tape.cut(0, 1))).samples;
    };
    const whole = await cutOf([sound.length]);
    expect(whole).toHaveLength(4800);
    // Pieces with an odd number of samples: every other one begins with a sample that is left out.
    for (const sizes of [[509], [510, 511], [1, 2, 3, 4, 5]])
      expect(await cutOf(sizes), sizes.join()).toEqual(whole);
  });

  it('leaves out what would turn into false tones, and keeps what was slow already', async () => {
    const high = new Tape(44_100);
    high.push(tone(15_000, 1, 44_100));
    expect(strength((await read(high.cut(0.1, 1))).samples)).toBeLessThan(0.05);
    const low = new Tape(16_000);
    low.push(tone(440, 1, 16_000));
    const { rate, samples } = await read(low.cut(0, 1));
    expect(rate).toBe(16_000);
    expect(samples).toHaveLength(16_000);
    // Louder than loud is cut off and does not turn over.
    const loud = new Tape(16_000);
    loud.push(Float32Array.of(3, -3, 0));
    expect((await read(loud.cut(0, 1))).samples).toEqual([1, -1, 0]);
  });
});
