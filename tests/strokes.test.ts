// What stands around a note, and what whoever plays it makes of that: a dot, a
// curved line, strokes through its stem, a wavy line, an eye above it, "Solo".

import { describe, expect, it } from 'vitest';
import { meaning } from '../src/engine/files/words';
import { asksOf } from '../src/engine/score/asks';
import { rolledBy, strikesOf } from '../src/engine/score/figures';
import { flowOf } from '../src/engine/score/flow';
import { ornamentOf, stepsOf } from '../src/engine/score/ornaments';
import { waiting } from '../src/engine/score/pace';
import { orderOf } from '../src/engine/score/repeats';
import { aloneIn, levelsOf, saidIn } from '../src/engine/score/says';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { crowdsOf, placesOfFew } from '../src/engine/score/seats';
import { parseScore } from '../src/engine/score/score';
import { loudnessOf } from '../src/engine/score/sheet';
import { TICKS_PER_QUARTER as QUARTER } from '../src/engine/score/ticks';
import { asPlayed, songAsPlayed } from '../src/features/songs/player';

const natural = () => 0;
const G = { letter: 'G', alter: 0, octave: 4 } as const;

describe('how notes hang together', () => {
  const line = (...keys: number[]) =>
    keys.map((midi, i) => ({ at: i, dur: 0.98, midi, voice: 0, on: false }));

  it('lasts until the next one begins, with a new stroke for each', () => {
    const flow = flowOf(line(67, 69, 69));
    expect(flow.map(({ lasts }) => lasts)).toEqual([1, 1, 0.98]);
    expect(flow.map(({ isJoined }) => !!isJoined)).toEqual([false, false, false]);
    expect(flow.map(({ repeats }) => !!repeats)).toEqual([false, true, false]);
  });

  it('goes over into the next one under a curved line, and where somebody sings', () => {
    const [slurred, sung] = [{ on: true }, { isSung: true }].map((how) =>
      flowOf(line(67, 69, 69).map((note) => ({ ...note, ...how }))),
    );
    expect(slurred!.map(({ goesOver }) => !!goesOver)).toEqual([true, true, false]);
    // The same key once more is a new syllable.
    expect(sung!.map(({ goesOver }) => !!goesOver)).toEqual([true, false, false]);
  });

  it('has a real gap only at a rest', () => {
    const [first] = flowOf([
      { at: 0, dur: 0.5, midi: 67, voice: 0 },
      { at: 1, dur: 0.5, midi: 69, voice: 0 },
    ]);
    expect(first).toMatchObject({ lasts: 0.5, rest: 0.5 });
  });
});

describe('the signs at a note', () => {
  const shown = { note: G, alterOf: natural, written: QUARTER, ticks: QUARTER };

  it('ask for something', () => {
    expect(asksOf([], shown)).toEqual({});
    expect(asksOf(['staccato'], shown)).toEqual({ isDotted: true });
    expect(asksOf(['staccato', 'tenuto'], shown)).toEqual({ isDotted: true, isCarried: true });
    expect(asksOf(['fermata', 'arpeggio'], shown)).toEqual({ isRolled: true });
    // Two strokes through a quarter note: sixteenths. Through an eighth, which has a flag already, one makes them.
    expect(asksOf(['//'], shown).every).toBe(QUARTER / 4);
    const eighth = { ...shown, written: QUARTER / 2, ticks: QUARTER / 2 };
    expect(asksOf(['/'], eighth).every).toBe(QUARTER / 4);
  });

  it('are strokes, and on a piano a trill is two keys in turn', () => {
    const four = strikesOf({ every: 0.25 }, 1, 'violins');
    expect(four.map(({ at, by }) => [at, by])).toEqual([0, 0.25, 0.5, 0.75].map((at) => [at, 0]));
    // Nobody is quicker than a hand can be.
    expect(strikesOf({ every: 0.01 }, 1, null).length).toBeLessThan(20);
    const ornament = ornamentOf(['trill'], G, natural)!;
    const keys = strikesOf({ ornament }, 1, null).map(({ by }) => by);
    expect(keys.length).toBeGreaterThan(8);
    expect(keys.every((by, i) => by === (i % 2 === 0 ? 2 : 0))).toBe(true);
    // Whoever has a bow or a breath trills on one tone.
    expect(strikesOf({ ornament }, 1, 'flute')).toHaveLength(1);
  });

  it('make a figure of the notes beside it, as the key has them', () => {
    const inG = ({ letter }: { letter: string }) => (letter === 'F' ? 1 : 0);
    expect(ornamentOf(['mordent'], G, natural)).toEqual({ figure: 'lower', above: 2, below: 2 });
    expect(ornamentOf(['turn'], G, inG)).toEqual({ figure: 'turn', above: 2, below: 1 });
    expect(ornamentOf(['staccato'], G, natural)).toBeUndefined();
    const turn = stepsOf(ornamentOf(['turn'], G, inG)!, 1);
    expect(turn.map(({ by }) => by)).toEqual([2, 0, -1, 0]);
    // A trill ends on its note, and a longer one has more of them.
    const trill = (lasts: number) => stepsOf(ornamentOf(['trill'], G, natural)!, lasts);
    expect(trill(1).at(-1)!.by).toBe(0);
    expect(trill(2).length).toBeGreaterThan(trill(1).length);
  });

  it('roll a chord from the lowest note up, around the beat', () => {
    const notes = [64, 60, 67].map((midi) => ({
      ...{ at: 2, dur: 1, midi, player: 0, isRolled: true },
    }));
    const [middle, low, high] = rolledBy(notes) as [number, number, number];
    expect(low).toBeLessThan(middle);
    expect(middle).toBeLessThan(high);
    expect(low + high).toBeCloseTo(0, 6);
    expect(rolledBy(notes.map((note) => ({ ...note, isRolled: false })))).toEqual([0, 0, 0]);
  });

  it('let everybody wait under an eye, on the last thing that is struck there', () => {
    const clock = (place: number) => place / QUARTER;
    const eyes = [{ from: QUARTER, to: 2 * QUARTER }];
    const waits = waiting(clock, eyes, [QUARTER, 2 * QUARTER]);
    expect([waits(QUARTER), waits(2 * QUARTER)]).toEqual([1, 2.5]);
    const moves = [QUARTER, 1.75 * QUARTER, 2 * QUARTER];
    const later = waiting(clock, eyes, moves);
    expect(moves.map(later)).toEqual([1, 1.75, 2.5]);
    // The other voices of an organ go around a tune whose lines end with such a sign.
    expect(moves.map(waiting(clock, eyes, moves, true))).toEqual([1, 1.75, 2]);
  });

  it('let them wait on a rest too, and on what is held over, on a page and in a song', () => {
    const abc =
      'X:1\nL:1/4\nM:4/4\nQ:1/4=60\nK:C\nCDE!fermata!z|C4-|C2!fermata!z2|C4-|!fermata!C4|C4|C4|C4|]\n';
    const at = ({ bars }: { bars: readonly { at: number }[] }) => bars.map((bar) => bar.at);
    const page = at(asPlayed(readAbc(abc)));
    const lasts = page.slice(1, 6).map((next, b) => (next - page[b]!).toFixed(1));
    expect(lasts).toEqual(['4.5', '4.0', '5.0', '4.0', '5.2']);
    const song = { score: parseScore(abc), said: [{ name: '' }], isGuitar: false };
    expect(at(songAsPlayed(song)).map((one) => one.toFixed(4))).toEqual(
      page.map((one) => one.toFixed(4)),
    );
  });

  it('let them wait as long in the song as on its page, over a rest nobody sees and over a very long one', () => {
    const sheet = readAbc(
      'X:1\nL:1/4\nM:4/4\nQ:1/4=60\nK:C\nV:1\nV:2\n[V:1] C4|C4|C4|C4|]\n[V:2] E2 z2|E4|!fermata!z14|E4|]\n',
    );
    const waits = structuredClone(sheet);
    Object.assign(waits.bars[0]!.voices[1]![1]!, { signs: '!fermata!', unseen: true });
    const text = writeSheet(waits).abc;
    expect(text).toContain('E4 !fermata!z4 | E8 | z8 z8 z8 !fermata!z4 | E8 |]');
    const at = ({ bars }: { bars: readonly { at: number }[] }) =>
      bars.map((bar) => bar.at.toFixed(3));
    const song = { score: parseScore(text), said: [{ name: '' }, { name: '' }], isGuitar: false };
    expect(at(songAsPlayed(song))).toEqual(at(asPlayed(waits)));
  });
});

describe('what stands on the page', () => {
  it('says in which order the bars come, with brackets', () => {
    const page = (bars: string) => orderOf(readAbc(`X:1\nL:1/4\nM:4/4\nK:C\n${bars}\n`));
    expect(page('|:CDEF|1 GGGG:|2 cccc|]')).toEqual([0, 1, 0, 2]);
    expect(page('CDEF|:GGGG:|cccc|]')).toEqual([0, 1, 1, 2]);
    expect(page('CDEF|GGGG|]')).toEqual([0, 1]);
  });

  it('says where one of a group plays alone', () => {
    const said = ['B, Solo', 'dolce', 'Tutti', 'Soli'].map((says, at) => ({ at, says }));
    expect(aloneIn(said)).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: Infinity },
    ]);
  });

  it('begins anew at a solo after an echo, but not where a composer has wedges', () => {
    const louds = (bars: string) => {
      const sheet = readAbc(`X:1\nL:1/4\nM:4/4\nK:C\n${bars}\n`);
      return levelsOf(loudnessOf(sheet), saidIn(sheet))[0]!.map(({ name }) => name);
    };
    expect(louds('!p!CDEF|"^Solo"GGGG|"^Tutti"!f!cccc|]')).toEqual(['p', 'f', 'mf']);
    expect(louds('!p!CDEF|"^Tasto Solo"GGGG|]')).toEqual(['p']);
    expect(louds('!p!CD!<(!EF|"^Solo"G!<)!GGG|]')).not.toContain('mf');
  });

  it('has a letter in its words, or a change, or only words', () => {
    expect(meaning('p dolce')).toMatchObject({ names: ['p'], says: 'dolce' });
    expect(meaning('cresc.')).toEqual({ grows: true });
    expect(meaning('con sordino').says).toBe('con sordino');
  });
});

describe('several who play', () => {
  it('are counted around each note, so that one who is left alone plays out', () => {
    const chord = [0, 1, 2, 3].map((lane) => ({ at: 0, dur: 4, midi: 60 + lane, lane }));
    const crowds = crowdsOf([...chord, { at: 10, dur: 4, midi: 72, lane: 0 }]);
    expect(crowds[0]).toBeGreaterThan(3);
    expect(crowds[4]).toBe(1);
  });

  it('stand apart where they are of one kind, and leave both ears as much to hear', () => {
    const [first, second, piano] = placesOfFew(['violin', 'violin', null], [1, 1, 5]);
    expect(first!.pan).toBeCloseTo(-second!.pan, 6);
    expect(first!.pan).toBeLessThan(0);
    expect(piano).toBeUndefined();
    // Who has more to play stands nearer to the middle.
    const [tune, other] = placesOfFew(['violin', 'violin'], [3, 1]);
    expect(Math.abs(tune!.pan)).toBeLessThan(Math.abs(other!.pan));
    expect(placesOfFew(['flute', 'violin'], [1, 1])).toEqual([undefined, undefined]);
    // Those who sing stand beside each other, whoever they are.
    expect(placesOfFew(['soprano', 'basso', null], [1, 1, 1]).map((desk) => !!desk)).toEqual([
      ...[true, true, false],
    ]);
  });
});
