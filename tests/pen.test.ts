import { describe, expect, it } from 'vitest';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { putInBar, takeOutBar } from '../src/engine/score/edit';
import {
  after,
  alterBy,
  barLine,
  begun,
  blankPen,
  countAt,
  dot,
  erase,
  finished,
  furthered,
  goBy,
  hasNotes,
  heard,
  keyByLastNote,
  moveBy,
  onto,
  otherNameFor,
  penAtEnd,
  pickAt,
  press,
  pressWith,
  redone,
  rest,
  shapeTo,
  tie,
  triplet,
  undone,
  unevenBars,
  writeAtEnd,
  writeOn,
  type Pen,
} from '../src/engine/score/pen';
import type { Base, Sheet } from '../src/engine/score/sheet';

// Writing a page by pressing keys and tapping pictures, as somebody does who
// copies it from paper. What is on the page is read as text, bar by bar.

const page = (sheet: Sheet) =>
  writeSheet(sheet)
    .abc.split('\n')
    .filter((line) => !/^([XTCMLQKV]:|%%)/.test(line))
    .join('\n')
    .trim();
const sheetOf = (abc: string) => readAbc(`X:1\nM:4/4\nL:1/4\n${abc}`);
const at = (bar: number, event: number, voice = 0) => ({ voice, bar, event });

/** A tune as it is copied: each key, and the picture after it where the shape is another one than before. */
function copied(steps: readonly (number | [number, Base] | ((pen: Pen) => Pen | null))[]): Pen {
  return steps.reduce<Pen>((pen, step) => {
    if (typeof step === 'function') return step(pen) ?? pen;
    if (typeof step === 'number') return press(pen, step);
    return shapeTo(press(pen, step[0]), step[1]);
  }, blankPen());
}

describe('copying a tune from paper', () => {
  it('takes a key for each note, and a picture only where the shape changes', () => {
    const pen = copied([60, 62, 64, 65, [67, 2], 67, [69, 8], 71, [72, 4], [71, 2]]);
    expect(page(pen.sheet)).toBe('C2 D2 E2 F2 | G4 G4 | AB c2 B4 |]');
    expect(pen.at).toEqual(at(2, 3));
  });

  it('puts a dot on a note and does not carry it on to one of another shape', () => {
    const pen = copied([60, dot, [62, 8], [64, 2]]);
    expect(page(pen.sheet)).toBe('C3 D E4 |]');
    const again = copied([60, dot, [62, 8], 64, [65, 4]]);
    expect(page(again.sheet)).toBe('C3 DE F2 |]');
    // Tapped once more, the dot goes again. A dot before the first note is for that one.
    expect(page(copied([60, dot, dot]).sheet)).toBe('C2 |]');
    expect(page(copied([dot, 60]).sheet)).toBe('C3 |]');
  });

  it('writes rests like notes, with their own shapes', () => {
    const pen = copied([60, rest, [62, 8], rest, (p) => shapeTo(p, 4)]);
    expect(page(pen.sheet)).toBe('C2 z2 D z2 |]');
  });

  it('ends a bar when it is full, or where a bar line is tapped: the notes before the first full bar', () => {
    const pen = copied([[62, 4], barLine, 67, 69, 71, 72, 74]);
    expect(page(pen.sheet)).toBe('D2 | G2 A2 B2 c2 | d2 |]');
    expect(pen.sheet.bars.length).toBe(3);
    expect(unevenBars(pen.sheet)).toEqual([]);
    // Tapped again at the same place, the bar line is not doubled.
    const twice = copied([62, barLine, barLine]);
    expect(twice.sheet.bars.length).toBe(2);
  });

  it('writes the second of two notes that are held together', () => {
    const pen = copied([60, 62, 64, 65, tie, (p) => shapeTo(p, 2)]);
    expect(page(pen.sheet)).toBe('C2 D2 E2 F2- | F4 |]');
    expect(heard(pen.sheet).at(-1)).toMatchObject({ at: 3, dur: 3, midi: [65] });
    // There is nothing to hold on before the first note, nor after a rest.
    expect(tie(blankPen())).toBeNull();
    expect(tie(copied([60, rest]))).toBeNull();
  });

  it('goes on with a triplet until it is full, and with plain notes after it', () => {
    const pen = copied([[60, 8], triplet, 62, 64, 65]);
    expect(page(pen.sheet)).toBe('(3:2:3CDE F |]');
  });

  it('makes a chord of keys that are pressed together', () => {
    const chord = (p: Pen) => pressWith(pressWith(p, 64), 67);
    expect(page(copied([60, chord, 62]).sheet)).toBe('[CEG]2 D2 |]');
    // Pressed once more, a key goes again; the last one stays.
    expect(page(copied([60, chord, (p) => pressWith(p, 60)]).sheet)).toBe('[EG]2 |]');
    expect(page(copied([(p: Pen) => pressWith(p, 60)]).sheet)).toBe('C2 |]');
  });

  it('names black keys as the key signature has them, and gives them their other name when asked', () => {
    const flat = {
      ...blankPen(),
      sheet: {
        ...blankPen().sheet,
        key: { tonic: { letter: 'F' as const, alter: 0 }, mode: 'major' as const },
      },
    };
    expect(page(press(flat, 70).sheet)).toBe('B2 |]');
    const sharp = press(blankPen(), 66);
    expect(page(sharp.sheet)).toBe('^F2 |]');
    expect(page(otherNameFor(sharp)!.sheet)).toBe('_G2 |]');
  });

  it('writes what sounds an octave lower where the clef says so', () => {
    const guitar = {
      ...blankPen().sheet,
      voices: [{ staff: 0, clef: 'treble-8' as const, name: '' }],
    };
    const pen = press({ ...blankPen(), sheet: guitar }, 52);
    expect(page(pen.sheet)).toBe('E2 |]');
    expect(heard(pen.sheet)[0]!.midi).toEqual([52]);
  });

  it('takes back the note written last, and the one before it', () => {
    const pen = copied([60, 62, 64, 65, 67, erase, erase]);
    expect(page(pen.sheet)).toBe('C2 D2 E2 |]');
    expect(pen.writes).toBe(true);
    expect(page(press(pen, 72).sheet)).toBe('C2 D2 E2 c2 |]');
    expect(hasNotes(copied([60, erase]).sheet)).toBe(false);
    expect(erase(blankPen()).sheet.bars.length).toBe(1);
  });
});

describe('changing a note that has been picked', () => {
  const sheet = sheetOf('K:C\nC D E F | G A [Bd] c | c4 |');
  const picked = (bar: number, event: number, index?: number) =>
    pickAt(penAtEnd(sheet), at(bar, event), index);

  it('puts what is played in its place, and stays there', () => {
    const pen = press(press(picked(0, 1), 67), 69);
    expect(page(pen.sheet)).toBe('C2 A2 E2 F2 | G2 A2 [Bd]2 c2 | c8 |]');
    expect(pen.at).toEqual(at(0, 1));
    expect(page(rest(picked(0, 1)).sheet)).toMatch(/^C2 z2 E2/);
  });

  it('moves it by steps and by half steps, one note of a chord if that is the one', () => {
    expect(page(moveBy(picked(0, 1), 2)!.sheet)).toMatch(/^C2 F2 E2/);
    expect(page(alterBy(picked(0, 1), 1)!.sheet)).toMatch(/^C2 \^D2 E2/);
    const low = moveBy(picked(1, 2, 0), 3)!;
    expect(page(low.sheet)).toContain('[de]2');
    // It has gone past the other one, and is still the one that is picked.
    expect(low.index).toBe(1);
    expect(page(alterBy(low, -1)!.sheet)).toContain('[d_e]2');
    expect(moveBy(pickAt(penAtEnd(sheet), at(2, 0)), 0)).toBeNull();
  });

  it('goes to the notes beside it, and writes on after the last', () => {
    let pen = goBy(picked(0, 3), 1);
    expect(pen).toMatchObject({ at: at(1, 0), writes: false });
    pen = goBy(goBy(pen, -1), -1);
    expect(pen.at).toEqual(at(0, 2));
    const end = goBy(picked(2, 0), 1);
    expect(end).toMatchObject({ at: at(2, 0), writes: true });
    expect(goBy(picked(0, 0), -1).at).toEqual(at(0, 0));
  });

  it('writes on behind it, in the length it has', () => {
    const half = shapeTo(picked(0, 1), 2);
    const pen = press(writeOn(half), 60);
    expect(page(pen.sheet)).toBe('C2 D4 C4 E2 F2 | G2 A2 [Bd]2 c2 | c8 |]');
    expect(unevenBars(pen.sheet)).toEqual([{ bar: 1, by: 3 }]);
    expect(writeAtEnd(picked(0, 0))).toMatchObject({ at: at(2, 0), writes: true });
  });

  it('takes a bar line away and puts it back', () => {
    const one = barLine(picked(0, 3))!;
    expect(one.sheet.bars.length).toBe(2);
    expect(barLine(one)!.sheet.bars.length).toBe(3);
    expect(page(barLine(one)!.sheet)).toBe(page(sheet));
  });

  it('stands on something after the page has become another one', () => {
    const short = sheetOf('K:C\nC |');
    expect(onto(picked(1, 2), short)).toMatchObject({ at: at(0, 0), writes: false });
    expect(onto(penAtEnd(sheet), sheetOf('K:C\nC D | E F G |')).at).toEqual(at(1, 2));
    // The voice it was in may be gone.
    const two = sheetOf('%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] C4 |\n[V:2] C,4 |');
    for (const pen of [penAtEnd(two, 1), pickAt(penAtEnd(two), at(0, 0, 1))])
      expect(onto(pen, short).at).toEqual(at(0, 0));
  });

  it('has no notes while there are only rests on it', () => {
    const pen = rest(blankPen())!;
    expect(pen.sheet.bars[0]!.voices[0]).toHaveLength(1);
    expect(hasNotes(pen.sheet)).toBe(false);
    expect(hasNotes(press(pen, 60).sheet)).toBe(true);
  });

  it('leaves nothing picked where the last note goes', () => {
    const pen = erase(erase(pickAt(copied([60, 62]), at(0, 1))));
    expect(pen.writes).toBe(true);
    expect(hasNotes(pen.sheet)).toBe(false);
  });
});

describe('what a bar holds', () => {
  it('is counted in what the time signature counts', () => {
    expect(countAt(blankPen())).toEqual({ bar: 1, has: 0, of: 4, unit: 'beat' });
    expect(countAt(copied([60, [62, 8]]))).toEqual({ bar: 1, has: 1.5, of: 4, unit: 'beat' });
    const six = penAtEnd(sheetOf('M:6/8\nK:C\nC/2 D/2 E/2 | F |'));
    expect(countAt(six)).toEqual({ bar: 1, has: 2, of: 6, unit: 'eighth' });
    const half = penAtEnd(sheetOf('M:2/2\nK:C\nC4 | D2 |'));
    expect(countAt(half)).toEqual({ bar: 2, has: 1, of: 2, unit: 'beat' });
  });

  it('is said of the voice the pen is in', () => {
    const two = sheetOf(
      '%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] C D E F | G4 |\n[V:2] C,4 | G,2 |',
    );
    expect(countAt(pickAt(penAtEnd(two), at(1, 0, 1)))).toMatchObject({ bar: 2, has: 2, of: 4 });
  });

  it('names the bars that do not add up', () => {
    const sheet = sheetOf('K:C\nG | C D E F | G A B | c4 | d d d d d | c3 |');
    expect(unevenBars(sheet)).toEqual([
      { bar: 2, by: -1 },
      { bar: 4, by: 1 },
    ]);
  });
});

describe('playing it back', () => {
  it('sounds from the bar it is asked for, held notes once, chords together', () => {
    const sheet = sheetOf('K:C\nC D E F | G A [Bd] c- | c4 |');
    expect(heard(sheet, 1)).toEqual([
      { at: 0, dur: 1, midi: [67], place: at(1, 0) },
      { at: 1, dur: 1, midi: [69], place: at(1, 1) },
      { at: 2, dur: 1, midi: [71, 74], place: at(1, 2) },
      { at: 3, dur: 5, midi: [72], place: at(1, 3) },
    ]);
  });

  it('sounds all voices, and in their own octaves', () => {
    const sheet = sheetOf(
      '%%score 1 | 2\nK:C\nV:1 clef=treble-8\nV:2 clef=bass\n[V:1] C D E F |\n[V:2] [C,G,]4 |',
    );
    expect(heard(sheet).map((h) => [h.at, h.midi, h.place.voice])).toEqual([
      [0, [48], 0],
      [0, [48, 55], 1],
      [1, [50], 0],
      [2, [52], 0],
      [3, [53], 0],
    ]);
  });
});

describe('going back', () => {
  const written = (keys: readonly number[]) =>
    keys.reduce((all, key) => after(all, press(all.now, key)), begun(blankPen()));

  it('undoes one step after the other, down to the empty page, and brings them again', () => {
    let all = written([60, 62, 64]);
    for (const left of ['C2 D2 |]', 'C2 |]']) {
      all = undone(all);
      expect(page(all.now.sheet)).toBe(left);
    }
    all = undone(all);
    expect(hasNotes(all.now.sheet)).toBe(false);
    // Further than that there is nothing.
    expect(undone(all)).toEqual(all);
    all = redone(redone(redone(redone(all))));
    expect(page(all.now.sheet)).toBe('C2 D2 E2 |]');
    expect(all.now.at).toEqual(at(0, 2));
  });

  it('forgets what was undone when something new is done, but not when the pen only goes about', () => {
    const back = undone(written([60, 62, 64]));
    const gone = after(back, goBy(back.now, -1));
    expect([gone.past.length, gone.future.length]).toEqual([2, 1]);
    expect(page(redone(gone).now.sheet)).toBe('C2 D2 E2 |]');
    const other = after(back, press(back.now, 67));
    expect(redone(other)).toEqual(other);
    expect(page(other.now.sheet)).toBe('C2 D2 G2 |]');
  });

  it('takes a chord that was struck at once for one step', () => {
    let all = written([60]);
    all = after(all, press(all.now, 64));
    all = furthered(all, pressWith(all.now, 67));
    all = furthered(all, pressWith(all.now, 71));
    expect(page(all.now.sheet)).toBe('C2 [EGB]2 |]');
    expect(page(undone(all).now.sheet)).toBe('C2 |]');
  });
});

describe('whole bars', () => {
  const TUNE = sheetOf('K:C\nC D E F | [K:G][M:3/4] G A B | c d e | f3 |]');

  it('can be taken out, and what held from them on holds from the next', () => {
    const less = takeOutBar(TUNE, at(1, 2));
    expect(page(less.sheet)).toBe('C2 D2 E2 F2 | [M:3/4][K:G]c2 d2 e2 | f6 |]');
    // The pen stands behind the last note of the bar before.
    expect(less.at).toEqual(at(0, 3));
    const first = takeOutBar(TUNE, at(0, 0));
    expect(page(first.sheet)).toBe('G2 A2 B2 | c2 d2 e2 | f6 |]');
    expect(first.at).toEqual(at(0, -1));
  });

  it('end a note that was held into them', () => {
    const tied = sheetOf('K:C\nC4- | C4 | D4 |]');
    expect(page(takeOutBar(tied, at(1, 0)).sheet)).toBe('C8 | D8 |]');
  });

  it('are emptied where there is only one', () => {
    const one = takeOutBar(sheetOf('K:C\nC D E F |]'), at(0, 2));
    expect(one.sheet.bars).toHaveLength(1);
    expect(hasNotes(one.sheet)).toBe(false);
    expect(press(penAtEnd(one.sheet), 60).sheet.bars).toHaveLength(1);
  });

  it('can be put in, full of rests, in the time of the bar before', () => {
    const more = putInBar(TUNE, at(1, 0));
    expect(page(more.sheet)).toBe('C2 D2 E2 F2 | z8 | [M:3/4][K:G]G2 A2 B2 | c2 d2 e2 |\nf6 |]');
    expect(more.at).toEqual(at(1, 0));
    const three = putInBar(TUNE, at(3, 0));
    expect(unevenBars(three.sheet)).toEqual([]);
    expect(three.sheet.bars).toHaveLength(5);
  });
});

describe('a page that is finished', () => {
  it('loses the empty bars at its end, where the next note would have gone', () => {
    const { sheet } = copied([[60, 1], 62, barLine]);
    expect(sheet.bars).toHaveLength(3);
    expect(page(finished(sheet))).toBe('C8 | D8 |]');
    const more = { ...sheet, bars: [...sheet.bars, { id: 99, voices: [[]] }] };
    expect(finished(more).bars).toHaveLength(2);
    // An empty bar between two others was left empty by somebody.
    const gap = { ...sheet, bars: [sheet.bars[0]!, sheet.bars[2]!, sheet.bars[1]!] };
    expect(finished(gap)).toBe(gap);
    // A page with nothing on it keeps its one bar.
    expect(finished(blankPen().sheet).bars).toHaveLength(1);
  });

  it('is in minor when it ends on the home note of the minor key, and in major otherwise', () => {
    const named = (abc: string) => {
      const { tonic, mode } = keyByLastNote(sheetOf(abc));
      return `${tonic.letter}${['b', '', '#'][tonic.alter + 1]} ${mode}`;
    };
    expect(named('K:C\nE D C B, | A,4 |]')).toBe('A minor');
    expect(named('K:C\nE D C D | C4 |]')).toBe('C major');
    expect(named('K:C\nE D C D | E4 |]')).toBe('C major');
    // Of a chord the highest note counts, and rests behind it do not.
    expect(named('K:G\nB, C D E | [B,E]2 z2 |]')).toBe('E minor');
    expect(named('K:Bb\nB, C D E | G,4 |]')).toBe('G minor');
    // Where the key changes on the way the last note says nothing about the first key.
    expect(named('K:C\nE D C D | [K:G] E4 |]')).toBe('C major');
    // The minor key of three flats has them already, and with G sharp it is not A flat.
    expect(named('K:E\nE F G A | ^c4 |]')).toBe('C# minor');
  });
});
