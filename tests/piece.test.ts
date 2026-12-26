import { describe, expect, it } from 'vitest';
import {
  alight,
  barAt,
  blocksOf,
  reachOfSpots,
  stretchAt,
  timeOfBar,
  type Spot,
} from '../src/engine/player/piece';

const spot = (at: number, dur: number, high = 60): Spot => ({ at, dur, high });
const bars = Array.from({ length: 10 }, (_, i) => ({ at: 2 * i, number: (i % 5) + 1, beats: 4 }));

describe('a piece that plays', () => {
  it('says what sounds at a moment, also after a jump back, and the very same list where nothing changed', () => {
    const [long, short, late] = [spot(0, 4), spot(1, 1, 64), spot(3, 1, 67)];
    const at = alight([long, short, late]);
    expect(at(0.5)).toEqual([long]);
    expect(at(1)).toEqual([long, short]);
    expect(at(1.5)).toBe(at(1.6));
    expect(at(2)).toEqual([long]);
    expect(at(3.5)).toEqual([long, late]);
    expect(at(5)).toHaveLength(0);
    expect(at(1.2)).toEqual([long, short]);
  });

  it('is looked at some bars at a time, and a bar that comes twice is found where it comes first', () => {
    expect(barAt(bars, 0)).toBe(0);
    expect(barAt(bars, 1.99)).toBe(0);
    expect(barAt(bars, 2)).toBe(1);
    expect(barAt(bars, 99)).toBe(9);
    expect(timeOfBar(bars, 3)).toBe(4);
    const piece = { bars, seconds: 20 };
    expect(stretchAt(piece, 9, 4)).toMatchObject({ from: 8, to: 16 });
    // The last page is shorter, and as wide as the others.
    expect(stretchAt(piece, 19, 4)).toMatchObject({ from: 16, to: 24 });
    expect(stretchAt(piece, 19, 4).bars).toHaveLength(2);
  });

  it('is drawn as blocks: the higher the higher up, and as long as it sounds', () => {
    const spots = [spot(0, 1, 60), spot(1, 2, 72), spot(9, 1, 65)];
    const reach = reachOfSpots(spots);
    expect(reach).toEqual({ low: 60, high: 72 });
    const blocks = blocksOf(spots, { from: 0, to: 4 }, reach).split('M').slice(1);
    expect(blocks).toHaveLength(2);
    const [low, high] = blocks.map((block) => block.split(/[ hvHz]/).map(Number));
    expect(low![0]).toBe(0);
    expect(high![0]).toBe(250);
    expect(high![1]!).toBeLessThan(low![1]!);
    expect(high![2]!).toBeGreaterThan(1.9 * low![2]!);
  });
});
