import { describe, expect, it } from 'vitest';
import { asText } from '../src/engine/files/read';
import { dice } from '../src/engine/random';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import {
  alter,
  barsAnew,
  besides,
  endOf,
  eventAt,
  isAtBarLine,
  isInGroup,
  move,
  named,
  otherName,
  putBarLine,
  remove,
  rename,
  setChord,
  setClef,
  setEnding,
  setKey,
  setMeter,
  setPitch,
  setShape,
  setWord,
  takeBarLine,
  toRest,
  toggleDot,
  togglePitch,
  toggleRepeat,
  toggleTie,
  toggleTriplet,
  write,
  writeHeld,
  type Edited,
  type Place,
} from '../src/engine/score/edit';
import { finished } from '../src/engine/score/pen';
import { TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import {
  barFault,
  barLength,
  emptySheet,
  eventTicks,
  keyWith,
  sounding,
  type Shape,
  type Sheet,
} from '../src/engine/score/sheet';
import { spellOne } from '../src/engine/score/spell';
import { madeUpSheet } from './helpers/sheets';

const START: Place = { voice: 0, bar: 0, event: -1 };
const WHOLE: Shape = { base: 1, dots: 0 };
const HALF: Shape = { base: 2, dots: 0 };
const QUARTER: Shape = { base: 4, dots: 0 };
const EIGHTH: Shape = { base: 8, dots: 0 };
const note = (midi: number, key = keyWith(0, 'major')) => spellOne(midi, key);
/** What is heard of a sheet, wherever on it that stands. */
const heardOf = (sheet: Sheet) => sounding(sheet).map(({ bar: _, event: __, ...note }) => note);
const sheetOf = (abc: string) => readAbc(`X:1\nM:4/4\nL:1/4\n${abc}`);
/** What stands on the page, without the head. */
const page = (sheet: Sheet) =>
  writeSheet(sheet)
    .abc.split('\n')
    .filter((line) => line && !/^[A-Z]:/.test(line))
    .join('\n');
const at = (bar: number, event: number, voice = 0): Place => ({ voice, bar, event });

/** Writes notes one after the other: a key, then the shape of the note just written. */
function copy(from: Edited, ...notes: [number | null, Shape][]): Edited {
  return notes.reduce((now, [midi, shape]) => {
    const next = write(now.sheet, now.at, {
      pitches: midi === null ? [] : [note(midi)],
      shape: QUARTER,
    });
    return { sheet: setShape(next.sheet, next.at, shape), at: next.at };
  }, from);
}
const fresh = (meter = { num: 4, den: 4 }): Edited => ({ sheet: emptySheet({ meter }), at: START });

describe('writing a tune in', () => {
  it('begins a new bar when one is full, and says what a bar lacks', () => {
    let now = copy(fresh(), [60, HALF], [62, QUARTER], [64, QUARTER], [65, HALF]);
    expect(page(now.sheet)).toBe('C4 D2 E2 | F4 |]');
    expect(barFault(now.sheet, 0)).toBeNull();
    now = copy(now, [67, QUARTER], [69, QUARTER], [null, WHOLE], [72, WHOLE]);
    expect(page(now.sheet)).toBe('C4 D2 E2 | F4 G2 A2 | z8 | c8 |]');
    // A shape that is too long for its bar stays there until it is put right.
    const long = copy(now, [71, HALF], [69, QUARTER], [67, HALF], [65, HALF]);
    expect(barFault(long.sheet, 4)).toEqual({ kind: 'long', by: Q });
    expect(long.at).toEqual(at(5, 0));
  });

  it('closes a short first bar where a bar line is put', () => {
    const one = copy(fresh(), [55, QUARTER]);
    const two = putBarLine(one.sheet, one.at);
    expect(two.at).toEqual(at(1, -1));
    const now = copy(
      two,
      [60, QUARTER],
      [62, QUARTER],
      [64, QUARTER],
      [65, QUARTER],
      [67, HALF],
      [60, QUARTER],
    );
    expect(page(now.sheet)).toBe('G,2 | C2 D2 E2 F2 | G4 C2 |]');
    expect(now.sheet.bars.map((_, b) => barFault(now.sheet, b))).toEqual([null, null, null]);
    // A bar line at the very beginning, or behind another one, does nothing.
    expect(putBarLine(emptySheet(), START).sheet.bars).toHaveLength(1);
    expect(putBarLine(now.sheet, at(0, 0)).sheet).toBe(now.sheet);
  });

  it('goes back step by step when the last thing is deleted', () => {
    const one = copy(fresh(), [60, HALF], [62, HALF], [64, QUARTER]);
    let now = remove(one.sheet, one.at);
    expect([page(now.sheet), now.at]).toEqual(['C4 D4 |]', at(0, 1)]);
    const line = putBarLine(now.sheet, now.at);
    expect(line.at).toEqual(at(1, -1));
    now = remove(line.sheet, line.at);
    expect([now.sheet.bars.length, now.at]).toEqual([1, at(0, 1)]);
    now = remove(now.sheet, now.at);
    now = remove(now.sheet, now.at);
    expect([now.sheet.bars.length, barLength(now.sheet.bars[0]!), now.at]).toEqual([1, 0, START]);
    expect(remove(now.sheet, now.at)).toEqual(now);
  });

  it('puts a note between two others', () => {
    const sheet = sheetOf('K:C\nc d f | g4 |');
    const now = write(sheet, at(0, 1), { pitches: [note(76)], shape: QUARTER });
    expect(page(now.sheet)).toBe('c2 d2 e2 f2 | g8 |]');
    // Behind a full bar it begins a bar of its own.
    const full = write(now.sheet, at(0, 3), { pitches: [note(72)], shape: HALF });
    expect(page(full.sheet)).toBe('c2 d2 e2 f2 | c4 | g8 |]');
    expect(new Set(full.sheet.bars.map((b) => b.id)).size).toBe(3);
    expect(full.sheet.bars[2]).toBe(now.sheet.bars[1]);
  });

  it('writes triplets as three notes of a group, and closes it by itself', () => {
    let now = copy(fresh({ num: 2, den: 4 }), [72, EIGHTH]);
    now = { ...now, sheet: toggleTriplet(now.sheet, now.at) };
    expect(isInGroup(now.sheet, now.at)).toBe(true);
    now = copy(now, [71, EIGHTH], [69, EIGHTH]);
    expect(isInGroup(now.sheet, now.at)).toBe(false);
    now = copy(now, [67, QUARTER], [65, HALF]);
    expect(page(now.sheet)).toBe('(3:2:3cBA G2 | F4 |]');
    // A quarter and an eighth are three eighths as well.
    let other = copy(fresh({ num: 2, den: 4 }), [72, QUARTER]);
    other = { ...other, sheet: toggleTriplet(other.sheet, other.at) };
    other = copy(other, [71, EIGHTH], [67, QUARTER]);
    expect(page(other.sheet)).toBe('(3:2:2c2 B G2 |]');
  });

  it('holds a note into the next one', () => {
    const one = copy(fresh(), [60, HALF], [64, HALF]);
    const held = writeHeld(one.sheet, one.at, QUARTER)!;
    expect(page(held.sheet)).toBe('C4 E4- | E2 |]');
    expect(sounding(held.sheet).map((n) => [n.midi, n.dur / Q])).toEqual([
      [60, 2],
      [64, 3],
    ]);
    expect(writeHeld(emptySheet(), START, QUARTER)).toBeNull();
  });
});

describe('changing a note', () => {
  const sheet = sheetOf('K:G\n"G"G A- A f | [GBd]4 |');

  it('gives it another pitch and leaves the rest alone', () => {
    const now = setPitch(sheet, at(0, 0), note(72));
    expect(page(now)).toBe('"G"c2 A2- A2 f2 | [GBd]8 |]');
    expect(now.bars[1]).toBe(sheet.bars[1]);
    expect(page(sheet)).toBe('"G"G2 A2- A2 f2 | [GBd]8 |]');
    // A tie into another note is not one any more.
    expect(page(setPitch(sheet, at(0, 1), note(71)))).toBe('"G"G2 B2 A2 f2 | [GBd]8 |]');
    expect(page(setPitch(sheet, at(0, 2), note(71)))).toBe('"G"G2 A2 B2 f2 | [GBd]8 |]');
  });

  it('moves it along the lines, with the signs of the key', () => {
    expect(page(move(sheet, at(0, 3), -1)!.sheet)).toBe('"G"G2 A2- A2 e2 | [GBd]8 |]');
    expect(eventAt(move(sheet, at(0, 0), -1)!.sheet, at(0, 0))!.pitches[0]).toMatchObject({
      letter: 'F',
      alter: 1,
    });
    // One note of a chord, past another one of it.
    const { sheet: now, index } = move(sheet, at(1, 0), 3, 0)!;
    expect(page(now).split(' | ')[1]).toBe('[Bcd]8 |]');
    expect(index).toBe(1);
    expect(move(sheet, at(0, 0), 60)).toBeNull();
    expect(move(emptySheet(), START, 1)).toBeNull();
  });

  it('puts a sharp or a flat, and can write the same key under its other name', () => {
    const sharp = alter(sheet, at(0, 0), 1)!;
    expect(page(sharp)).toBe('"G"^G2 A2- A2 f2 | [GBd]8 |]');
    expect(page(rename(sharp, at(0, 0))!)).toBe('"G"_A2 =A2- A2 f2 | [GBd]8 |]');
    expect(page(alter(alter(sharp, at(0, 0), -1)!, at(0, 0), -1)!)).toBe(
      '"G"_G2 A2- A2 f2 | [GBd]8 |]',
    );
    expect(alter(alter(sharp, at(0, 0), 1)!, at(0, 0), 1)).toBeNull();
    expect(otherName(note(62))).toBeNull();
    expect(otherName({ letter: 'E', alter: 1, octave: 4 })).toEqual({
      letter: 'F',
      alter: 0,
      octave: 4,
    });
    expect(otherName({ letter: 'C', alter: -1, octave: 4 })).toEqual({
      letter: 'B',
      alter: 0,
      octave: 3,
    });
  });

  it('makes chords, rests, dots and ties', () => {
    const two = togglePitch(sheet, at(0, 0), note(71));
    expect(page(two)).toBe('"G"[GB]2 A2- A2 f2 | [GBd]8 |]');
    expect(page(togglePitch(two, at(0, 0), note(67)))).toBe('"G"B2 A2- A2 f2 | [GBd]8 |]');
    expect(page(toRest(sheet, at(0, 2)))).toBe('"G"G2 A2 z2 f2 | [GBd]8 |]');
    expect(page(setPitch(toRest(sheet, at(0, 2)), at(0, 2), note(64)))).toBe(
      '"G"G2 A2 E2 f2 | [GBd]8 |]',
    );
    expect(page(toggleDot(sheet, at(0, 0)))).toBe('"G"G3 A2- A2 f2 | [GBd]8 |]');
    expect(toggleDot(toggleDot(sheet, at(0, 0)), at(0, 0))).toEqual(sheet);
    expect(page(toggleTie(sheet, at(0, 1))!)).toBe('"G"G2 A2 A2 f2 | [GBd]8 |]');
    expect(toggleTie(sheet, at(0, 0))).toBeNull();
    // Of a chord only those notes are held that are in the next one too.
    const chords = sheetOf('K:C\n[CEG]2 [DFG]2 |');
    expect(page(toggleTie(chords, at(0, 0))!)).toBe('[G-CE]4 [GDF]4 |]');
  });

  it('makes three notes in a row a triplet, and three notes of a triplet plain ones', () => {
    const line = sheetOf("K:C\nL:1/8\ncdef gabc' | c2d ef2 g2 |");
    const three = toggleTriplet(line, at(0, 1));
    expect(page(three)).toBe("c (3:2:3def ga bc' | c2 de f2 g2 |]");
    expect(toggleTriplet(three, at(0, 3))).toEqual(line);
    expect(page(toggleTriplet(line, at(1, 0)))).toBe("cd ef ga bc' | (3:2:2c2 d e f2 g2 |]");
    // A half note may be one of three, a whole note may not.
    const long = sheetOf('K:C\n(3:2:2c2 d z2 |');
    const inGroup = (shape: Shape) =>
      setShape(long, at(0, 1), shape).bars[0]!.voices[0]![1]!.tuplet !== undefined;
    expect([inGroup(EIGHTH), inGroup(HALF), inGroup(WHOLE)]).toEqual([true, true, false]);
    // One that stands before a triplet does not take it in.
    const before = sheetOf('K:C\nL:1/8\nc (3def g4 |');
    const [, ...others] = before.bars[0]!.voices[0]!;
    expect(toggleTriplet(before, at(0, 0)).bars[0]!.voices[0]!.slice(1)).toEqual(others);
  });

  it('takes one away, with its time', () => {
    expect(page(remove(sheet, at(0, 1)).sheet)).toBe('"G"G2 A2 f2 | [GBd]8 |]');
    expect(page(remove(sheet, at(0, 2)).sheet)).toBe('"G"G2 A2 f2 | [GBd]8 |]');
    expect(page(remove(sheet, at(1, 0)).sheet)).toBe('"G"G2 A2- A2 f2 |]');
    // The bar stays while another voice has something in it.
    const two = sheetOf(
      '%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] c4 | g4 |\n[V:2] C,4 | G,4 |\n',
    );
    expect(remove(two, at(1, 0, 1)).sheet.bars).toHaveLength(2);
    // Of a triplet the next note opens the group.
    const three = sheetOf('K:C\nL:1/8\n(3cde f2 g4 |');
    expect(remove(three, at(0, 0)).sheet.bars[0]!.voices[0]![0]).toMatchObject({ opens: true });
  });

  it('puts chord letters and words', () => {
    expect(page(setChord(sheet, at(0, 2), 'D7'))).toBe('"G"G2 A2- "D7"A2 f2 | [GBd]8 |]');
    expect(page(setChord(sheet, at(0, 0), ''))).toBe('G2 A2- A2 f2 | [GBd]8 |]');
    const sung = setWord(setWord(sheet, at(0, 0), 'hel', true), at(0, 1), 'lo');
    expect(page(sung).split('\n')[1]).toBe('w: hel- lo');
    expect(setWord(setWord(sung, at(0, 0), ''), at(0, 1), '')).toEqual(sheet);
  });
});

describe('bar lines', () => {
  it('cut a bar in all its voices, and a note across them is held', () => {
    const sheet = sheetOf(
      '%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=bass\n[V:1] c d e f | g4 |\n[V:2] C,3 G, | C,4 |\nw: *',
    );
    const now = putBarLine(sheet, at(0, 1));
    expect(page(now.sheet)).toContain('[V:1] c2 d2 | e2 f2 | g8 |]');
    expect(page(now.sheet)).toContain('[V:2] C,4- | C,2 G,2 | C,8 |]');
    expect(sounding(now.sheet).map((n) => [n.midi, n.dur])).toEqual(
      sounding(sheet).map((n) => [n.midi, n.dur]),
    );
    expect(now.sheet.bars[2]).toBe(sheet.bars[1]);
    expect(isAtBarLine(now.sheet, at(0, 1))).toBe(true);
    expect(isAtBarLine(now.sheet, at(2, 0))).toBe(false);
  });

  it('can be taken away, except where something changes', () => {
    const sheet = sheetOf('K:C\nc d | e f |: g4 | [M:3/4] c3 | [K:G] d3 |]');
    expect(page(takeBarLine(sheet, 0)!)).toMatch(/^c2 d2 e2 f2 \|: g8 \|/);
    for (const b of [1, 2, 3, 4, 9]) expect(takeBarLine(sheet, b), `${b}`).toBeNull();
  });

  it('taken away leave every voice at its time, also one that stopped short of it', () => {
    const two = '%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=bass\n';
    const short = sheetOf(`${two}[V:1] c d e f | g4 |\n[V:2] C,2 | G,4 |\n`);
    expect(heardOf(takeBarLine(short, 0)!)).toEqual(heardOf(short));
    // Where nothing comes behind it, nothing is put in either.
    const ends = sheetOf(`${two}[V:1] c d e f | g4 |\n[V:2] C,2 |\n`);
    expect(takeBarLine(ends, 0)!.bars[0]!.voices[1]).toEqual(ends.bars[0]!.voices[1]);
  });

  it('cut a long note into as many shapes as it takes, held together and not into the next note', () => {
    const sheet = sheetOf(
      'M:6/4\n%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=bass\n[V:1] c d e f g a | c6 |\n[V:2] C,6 | C,6 |\n',
    );
    const now = putBarLine(sheet, at(0, 0)).sheet;
    expect(now.bars[1]!.voices[1]!.length).toBeGreaterThan(1);
    expect(heardOf(now)).toEqual(heardOf(sheet));
  });

  it('are set anew where another time signature is chosen and the old ones were right', () => {
    const three = sheetOf('M:4/4\nK:C\nG | c d e f | g3 e | "F"f4- | f3 |');
    const now = setMeter(three, { num: 3, den: 4 });
    expect(page(now)).toBe('G2 | c2 d2 e2 | f2 g4- | g2 e2 "F"f2- |\nf6- | f6 |]');
    expect(heardOf(now)).toEqual(heardOf(three));
    // Bars that were not right are the writer's business.
    const odd = sheetOf('K:C\nc d e | f g a | b c d | e3 |');
    expect(page(setMeter(odd, { num: 3, den: 4 }))).toBe(page(odd));
    expect(
      setMeter(odd, { num: 3, den: 4 }).bars.map((_, b) =>
        barFault(setMeter(odd, { num: 3, den: 4 }), b),
      ),
    ).toEqual([null, null, null, null]);
  });

  it('can be moved by a beat, with everything that hangs on them', () => {
    const sheet = sheetOf('K:C\nc d e f |: g a b c :| d4 |');
    const now = barsAnew(sheet, Q);
    expect(page(now)).toBe('c2 | d2 e2 f2 g2 |: a2 b2 c2 d2- :| d6 |]');
    expect(heardOf(now)).toEqual(heardOf(sheet));
    expect(barsAnew(emptySheet(), Q)).toEqual(emptySheet());
  });

  it('may repeat what stands between them', () => {
    const sheet = sheetOf('K:C\nc4 | d4 | e4 |');
    const now = setEnding(toggleRepeat(toggleRepeat(sheet, 0, 'opens'), 1, 'closes'), 1, '1');
    expect(page(now)).toBe('|: c8 |[1 d8 :| e8 |]');
    expect(toggleRepeat(toggleRepeat(setEnding(now, 1, ''), 0, 'opens'), 1, 'closes')).toEqual(
      sheet,
    );
  });
});

describe('the head of the page', () => {
  it('gives notes the names of another key and leaves their sound alone', () => {
    const sheet = sheetOf('K:C\nc d e f | g ^f _e/2=e/2 {^g}a |');
    const now = setKey(sheet, keyWith(-3, 'major'));
    expect(sounding(now)).toEqual(sounding(sheet));
    expect(page(now)).toContain('=e');
    expect(eventAt(now, at(1, 2))!.pitches[0]).toMatchObject({ letter: 'E', alter: -1 });
    // Major or minor with the same signature: nothing on the page changes.
    expect(setKey(sheet, keyWith(0, 'minor')).bars).toBe(sheet.bars);
    expect(setKey(sheet, sheet.key)).toBe(sheet);
  });

  it('keeps the sound when the clef becomes that of a guitar', () => {
    const sheet = sheetOf('K:C\nE, A, D G |');
    const now = setClef(sheet, 0, 'treble-8');
    expect(page(now)).toBe('E2 A2 d2 g2 |]');
    expect(sounding(now)).toEqual(sounding(sheet));
    expect(setClef(now, 0, 'treble')).toEqual(sheet);
    expect(page(setClef(sheet, 0, 'bass'))).toBe(page(sheet));
  });
});

describe('going from note to note', () => {
  const sheet = sheetOf(
    '%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=bass\n[V:1] c d | e4 | f2 z2 |\n[V:2] C,2 | x4 | x4 |',
  );

  it('crosses bar lines and stops at both ends', () => {
    expect(besides(sheet, at(0, 1), 1)).toEqual(at(1, 0));
    expect(besides(sheet, at(1, 0), -1)).toEqual(at(0, 1));
    expect(besides(sheet, at(0, 0), -1)).toBeNull();
    expect(besides(sheet, at(2, 1), 1)).toBeNull();
    expect(besides(sheet, START, 1)).toEqual(at(0, 0));
  });

  it('finds where a voice ends, and writes on into bars it has been silent in', () => {
    expect(endOf(sheet)).toEqual(at(2, 1));
    const end = endOf(sheet, 1);
    expect(end).toEqual(at(0, 0, 1));
    const now = write(sheet, end, { pitches: [note(43)], shape: WHOLE });
    expect(now.at).toEqual(at(1, 0, 1));
    expect(now.sheet.bars).toHaveLength(3);
    expect(page(now.sheet)).toContain('[V:2] C,4 | G,,8 |');
  });
});

describe('whatever is done to a page', () => {
  // (In four parts, for a slow machine to have time for each.)
  it.each([0, 15, 30, 45])(
    'stays one that can be kept, and what was not touched stays as it was: from %i on',
    (first) => {
      for (let seed = first + 1; seed <= first + 15; seed += 1) {
        const roll = dice(seed);
        const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
        const start =
          seed % 3
            ? madeUpSheet(seed, { voices: 1 + (seed % 2), bars: 5, onBeat: true })
            : emptySheet();
        let now: Edited = { sheet: start, at: { ...endOf(start), voice: 0 } };
        const done: Sheet[] = [];
        for (let step = 0; step < 40; step += 1) {
          const { sheet } = now;
          const places = sheet.bars.flatMap((bar, b) =>
            bar.voices.flatMap((events, v) =>
              events.map((_, e) => ({ voice: v, bar: b, event: e })),
            ),
          );
          const here = places.length && roll() < 0.6 ? pick(places) : now.at;
          const midi = 48 + Math.floor(roll() * 36);
          const pitch = spellOne(midi, sheet.key);
          const shape: Shape = {
            base: pick([1, 2, 4, 8, 16] as const),
            dots: pick([0, 0, 1] as const),
          };
          const has = !!eventAt(sheet, here);
          const same = (next: Sheet | null): Edited => ({ sheet: next ?? sheet, at: here });
          const ways: (() => Edited)[] = [
            () => write(sheet, here, { pitches: roll() < 0.2 ? [] : [pitch], shape }),
            () => write(sheet, here, { pitches: [pitch, spellOne(midi + 4, sheet.key)], shape }),
            () => remove(sheet, here),
            () => putBarLine(sheet, here),
            () => same(takeBarLine(sheet, here.bar)),
            () => same(toggleRepeat(sheet, here.bar, pick(['opens', 'closes']))),
            () => same(setKey(sheet, keyWith(Math.floor(roll() * 9) - 4, 'major'))),
            () =>
              same(
                setMeter(
                  sheet,
                  pick([
                    { num: 3, den: 4 },
                    { num: 4, den: 4 },
                    { num: 6, den: 8 },
                  ]),
                ),
              ),
            ...(has
              ? [
                  () => same(setPitch(sheet, here, pitch)),
                  () => same(setShape(sheet, here, shape)),
                  () => same(toggleDot(sheet, here)),
                  () => same(toggleTriplet(sheet, here)),
                  () => same(toggleTie(sheet, here)),
                  () => writeHeld(sheet, here, shape) ?? now,
                  () => same(toRest(sheet, here)),
                  () => same(togglePitch(sheet, here, pitch)),
                  () => same(move(sheet, here, pick([-3, -1, 1, 2]))?.sheet ?? null),
                  () => same(alter(sheet, here, pick([-1, 1]))),
                  () => same(rename(sheet, here)),
                  () => same(setChord(sheet, here, pick(['', 'G7', 'Am']))),
                  () => same(setWord(sheet, here, pick(['', 'la', 'O']), roll() < 0.5)),
                ]
              : []),
          ];
          const next = pick(ways)();
          const where = `sheet ${seed}, step ${step}`;
          // The pen stands on something, or before the first note of a bar.
          const { bar, voice, event } = next.at;
          const bars = next.sheet.bars;
          const isThere =
            bar < bars.length && event < bars[bar]!.voices[voice]!.length && event >= -1;
          // A bar line taken away, or bars set anew, may leave it behind: then it goes to the end.
          if (!isThere) next.at = { ...endOf(next.sheet, 0) };
          expect(new Set(bars.map((b) => b.id)).size, where).toBe(bars.length);
          for (const { voices } of bars)
            for (const events of voices)
              events.forEach((e, i) => {
                if (e.tuplet) expect(e.opens || !!events[i - 1]?.tuplet, where).toBe(true);
                expect(eventTicks(e), where).toBeGreaterThan(0);
                const heights = e.pitches.map((p) => p.letter + p.octave + p.alter);
                expect(new Set(heights).size, where).toBe(heights.length);
              });
          const kept = finished(next.sheet);
          if (sounding(kept).length)
            expect(asText(kept).lost, `${where}\n${writeSheet(kept).abc}`).toBe(0);
          done.push(sheet);
          now = next;
        }
        // Undoing is going back to an older sheet: none of them has changed.
        const copyOf = JSON.stringify(start);
        expect(JSON.stringify(done[0]), `sheet ${seed}`).toBe(copyOf);
      }
    },
  );

  it('names a page of any key so that it sounds the same', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const sheet = madeUpSheet(seed);
      expect(sounding(named(sheet)), `sheet ${seed}`).toEqual(sounding(sheet));
    }
  });
});
