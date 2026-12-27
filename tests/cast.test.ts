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

  it('is the choir, where oboes and flutes were typed in for singers', () => {
    const four = [68, 68, 41, 42].map((program) => part('', program, true));
    expect(cast('Voice (SATB)', ...four)).toEqual([52, 52, 52, 52]);
    expect(castBy('Voice (SATB)', four).map((role) => role?.name)).toEqual([
      'Soprano',
      'Alto',
      'Tenor',
      'Bass',
    ]);
    const harpsichord = part('', 6);
    expect(
      cast('Voices (SSA), Basso Continuo', ...[68, 68, 70].map((p) => part('', p)), harpsichord),
    ).toEqual([52, 52, 52, null]);
    // Three staves that are called after singers, whatever sound they were given.
    const [cantus, altus, bassus] = [part('cantus', 24), part('altus', 6), part('bassus', 32)];
    expect(cast('Voice', cantus, altus, bassus)).toEqual([52, 52, 52]);
    // Whoever stands beside them stays.
    const names = [part('sopran', 74), part('alt', 56), part('tenor', 74), part('bass', 74)];
    expect(cast('SATB, Organ', ...names, part('', 74))).toEqual([52, 52, 52, 52, 19]);
    const sung = ['sopVoice', 'altVoice', 'tenVoice', 'basVoice'].map((name) => part(name));
    expect(cast('SATB, Organ', ...sung, part('organLeftVoice'))[4]).toBe(19);
    // One singer: the one player who is not on the list, or whoever is called after a singer.
    const oboe = part('', 68, true);
    expect(castBy('Voice (Soprano) and Basso Continuo', [oboe, harpsichord])).toEqual([
      { name: 'Voice', program: 52 },
      null,
    ]);
    const hands = [part('up', 0), part('down', 0)];
    expect(cast('Voice and Piano', part('Singstimme', 19), ...hands)).toEqual([52, null, null]);
    expect(cast('Voice and Piano', part('Voice'), part('Violin', 40, true), ...hands)[1]).toBe(
      null,
    );
  });

  it('is the one of the list whom nobody plays, where one part is for nobody on it', () => {
    const piano = [part('up', 0), part('down', 0)];
    expect(cast('Trumpet, Percussion and Piano', part('flute'), ...piano)).toEqual([
      56,
      null,
      null,
    ]);
    const violins = [part('', 40), part('', 41), part('', 40), part('', 6)];
    expect(cast('3 Violins, Continuo', ...violins)).toEqual([null, 40, null, null]);
    expect(cast('Violine', part('', 40), part('', 41))).toEqual([null, 40]);
    expect(cast('Violin and Organ', part('', 40), ...piano)).toEqual([null, 19, 19]);
    const guitars = [part('pianoUp', 24), part('pianoDown', 24)];
    expect(cast('Voice and Piano', part('chant', 73, true), ...guitars)).toEqual([52, 0, 0]);
    // A part of which the file says nothing is the cello's, where the list has one and no keyboard.
    expect(
      cast('Flute, Violin, Violone, Cello', ...[73, 40].map((p) => part('', p)), part('')),
    ).toEqual([null, null, 42]);
  });

  it('sounds an octave lower where notes for the guitar were typed as they are printed', () => {
    expect(isAsPrinted('Guitar', [52, 64, 71])).toBe(true);
    // The lowest string let down to D. Without the highest string it is a piece that lies low.
    expect(isAsPrinted('Guitar', [50, 64, 76])).toBe(true);
    expect(isAsPrinted('Guitar', [50, 64, 74])).toBe(false);
    expect(isAsPrinted('Guitar', [])).toBe(false);
    expect(isAsPrinted('2 Guitars', [40, 64, 76])).toBe(false);
    expect(isAsPrinted('Piano', [52, 64, 76])).toBe(false);
  });
});
