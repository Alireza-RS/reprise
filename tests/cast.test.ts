import { describe, expect, it } from 'vitest';
import { castBy, isAsPrinted, type Part } from '../src/engine/files/cast';

// Who plays a piece from a library, where its list says one thing beside the title and its file another.

const part = (name: string, program?: number, isLine = false): Part => ({
  name,
  isLine,
  ...(program !== undefined ? { program } : {}),
});
/** The sound that each part gets, by its number, and null where the file is left as it is. */
const cast = (words: string, ...parts: Part[]) =>
  castBy(words, parts).map((role) => role?.program ?? null);

describe('who plays a piece from a library', () => {
  it('is whom its list names, where the file leaves everything to a piano', () => {
    const [upper, lower] = [part('upper', 0), part('lower', 0)];
    expect(cast('2 Guitars', upper, lower)).toEqual([24, 24]);
    expect(cast('Flute, Guitar', upper, lower)).toEqual([73, 24]);
    expect(cast('Voice (SATB)', upper, lower, part('', 0), part('', 0))).toEqual([52, 52, 52, 52]);
    expect(castBy('2 Mandolins', [upper, lower]).map((role) => role?.name)).toEqual([
      'Mandolin 1',
      'Mandolin 2',
    ]);
  });

  it('is an organ, where flutes and a tuba stand in for its pipes', () => {
    expect(cast('Organ', part('Right', 73), part('Left', 74), part('Pedal', 58))).toEqual([
      19, 19, 19,
    ]);
    // (A harpsichord is a clavier as well as a piano is.)
    expect(cast('Clavier', part('', 6), part('', 6))).toEqual([null, null]);
  });

  it('is left to the file where that knows better', () => {
    const piano = [part('Piano', 0), part('Piano', 0)];
    expect(cast('Voice and Piano', part('Voice', 0, true), ...piano)).toEqual([52, null, null]);
    expect(cast('Cello', part('Cello', 42), ...piano)).toEqual([null, null, null]);
    expect(cast('Violin and Orchestra', part('Flute', 73), part('Violin', 40))).toEqual([
      null,
      null,
    ]);
    expect(cast('', ...piano)).toEqual([null, null]);
  });

  it('sounds an octave lower where notes for the guitar were typed as they are printed', () => {
    expect(isAsPrinted('Guitar', [52, 64, 76])).toBe(true);
    expect(isAsPrinted('2 Guitars', [40, 64, 76])).toBe(false);
    expect(isAsPrinted('Piano', [52, 64, 76])).toBe(false);
  });
});
