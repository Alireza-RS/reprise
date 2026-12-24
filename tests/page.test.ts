import { describe, expect, it } from 'vitest';
import { readAbc, readPlaced } from '../src/engine/score/abc';
import { barLine, blankPen, penAtEnd, pickAt, press, type Pen } from '../src/engine/score/pen';
import { sounding, type Sheet } from '../src/engine/score/sheet';
import { barsShown, isAtFullEnd, pageView, windowFor } from '../src/features/songs/page';
import { shapeName } from '../src/features/songs/shapes';
import { chordsOfKey, chordsUsed, firstOctave, nextToSing } from '../src/features/songs/tabs';
import { madeUpSheet } from './helpers/sheets';

// What the editor shows of a page, and what its rows of buttons offer.

const sheetOf = (body: string, head = 'M:4/4\nL:1/4\nK:C') => readAbc(`X:1\n${head}\n${body}\n`);
const long = (bars: number, head?: string) =>
  sheetOf(`${'C D E F | '.repeat(bars - 1)}G4 |]`, head);
const TWO_STAVES = 'M:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass';
const staves = (bars: number) =>
  sheetOf(`[V:1] ${'C D E F | '.repeat(bars)}\n[V:2] ${'C,4 | '.repeat(bars)}`, TWO_STAVES);
const at = (bar: number, event: number, voice = 0) => ({ voice, bar, event });

describe('the bars that are shown', () => {
  it('are fewer where there are more staves', () => {
    expect(barsShown(long(4))).toBe(12);
    expect(barsShown(staves(4))).toBe(8);
  });

  it('stay the same while the pen stays among them, and otherwise end with those around it', () => {
    const sheet = long(40);
    expect(windowFor(sheet, 5, 0)).toBe(0);
    expect(windowFor(sheet, 11, 0)).toBe(0);
    // Bar 12 is the first of the fourth line: that line and the two before it.
    expect(windowFor(sheet, 12, 0)).toBe(4);
    expect(windowFor(sheet, 39, 4)).toBe(28);
    expect(windowFor(sheet, 3, 28)).toBe(0);
    for (let bar = 0; bar < 40; bar += 1) {
      const from = windowFor(sheet, bar, 28);
      expect(bar >= from && bar < from + 12, `bar ${bar}`).toBe(true);
    }
    // A page that has become shorter than where the window stood.
    expect(windowFor(long(3), 2, 28)).toBe(0);
  });

  it('are text in which every note is found again, wherever the window stands', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const sheet = madeUpSheet(seed);
      const pen: Pen = { ...penAtEnd(sheet), at: at(0, 0), writes: false };
      for (const from of [0, Math.floor(sheet.bars.length / 2)]) {
        const view = pageView(pen, from);
        // The library counts what stands before a note, a chord letter or little notes, as part of it.
        const theirs = readPlaced(view.abc)
          .places.flat(2)
          .sort((a, b) => a - b);
        const found = view.notes.map(({ char }) => theirs.findLast((other) => other <= char));
        expect(new Set(found).size, `sheet ${seed}`).toBe(view.notes.length);
        expect(found).not.toContain(undefined);
        for (const { at: place } of view.notes)
          expect(sheet.bars[place.bar]!.voices[place.voice]![place.event]).toBeDefined();
        const events = sheet.bars
          .slice(view.from, view.to)
          .reduce((sum, bar) => sum + bar.voices.reduce((all, v) => all + v.length, 0), 0);
        expect(view.notes).toHaveLength(events);
      }
    }
  });

  it('say the key and the time signature that hold there, but not the tempo', () => {
    const sheet = sheetOf(
      `${'C D E F | '.repeat(12)}[K:D][M:3/4] D E F | G3 |]`,
      'M:4/4\nL:1/4\nQ:1/4=90\nK:C',
    );
    const view = pageView({ ...penAtEnd(sheet), writes: false }, 13);
    expect(view.abc).toMatch(/^M:3\/4$/m);
    expect(view.abc).toMatch(/^K:D/m);
    expect(view.abc).not.toMatch(/^Q:/m);
  });
});

describe('where the next note goes', () => {
  const written = (keys: readonly number[]) => keys.reduce(press, blankPen());

  it('is at the beginning of an empty page', () => {
    const view = pageView(blankPen(), 0);
    expect(view.notes).toEqual([]);
    expect(view.caret).toMatchObject({ side: 'before' });
    // What makes room there is not printed.
    expect(view.abc).toContain('x');
  });

  it('is behind the last one, and at the beginning of the next bar once this one is full', () => {
    const three = pageView(written([60, 62, 64]), 0);
    expect(three.caret).toEqual({ char: three.notes.at(-1)!.char, side: 'behind' });
    expect(three.to).toBe(1);
    // Far down a long page as well, where only its last bars are shown.
    const far = pageView(penAtEnd(long(40)), 32);
    expect(far.caret).toMatchObject({ side: 'before' });
    expect(far.caret!.char).toBeGreaterThan(far.notes.at(-1)!.char);
    const within = pageView({ ...penAtEnd(long(40)), at: at(38, 1) }, 32);
    const there = within.notes.find((n) => n.at.bar === 38 && n.at.event === 1)!;
    expect(within.caret).toEqual({ char: there.char, side: 'behind' });
    // The first note is no other than the rest.
    expect(pageView(written([60]), 0).caret).toMatchObject({ side: 'behind' });
    const full = written([60, 62, 64, 65]);
    expect(isAtFullEnd(full)).toBe(true);
    const four = pageView(full, 0);
    expect(four.caret).toMatchObject({ side: 'before' });
    expect(four.caret!.char).toBeGreaterThan(four.notes.at(-1)!.char);
    // The page itself has only the one bar yet.
    expect(full.sheet.bars).toHaveLength(1);
    expect(four.to).toBe(1);
    // With a bar line put by hand the bar is there already, and nothing is at its end.
    const put = barLine(written([60]))!;
    expect(isAtFullEnd(put)).toBe(false);
    expect(pageView(put, 0).caret).toMatchObject({ side: 'before' });
  });

  it('is nowhere while a note is picked', () => {
    const picked = pickAt(written([60, 62, 64, 65]), at(0, 1));
    expect(pageView(picked, 0).caret).toBeNull();
    expect(isAtFullEnd(picked)).toBe(false);
  });

  it('leaves the end of the page open while the pen writes there, and closes it otherwise', () => {
    expect(pageView(written([60]), 0).abc.trimEnd()).toMatch(/\[\|\]$/);
    expect(pageView(pickAt(written([60]), at(0, 0)), 0).abc.trimEnd()).toMatch(/[^[]\|\]$/);
    const inTheMiddle: Pen = { ...penAtEnd(long(40)), at: at(3, 1) };
    expect(pageView(inTheMiddle, 0).abc).not.toContain('[|]');
  });
});

describe('what the rows offer', () => {
  it('are the keys the clef has room for', () => {
    const clefs = sheetOf('[V:1] C4 |]\n[V:2] C,4 |]', TWO_STAVES);
    expect([firstOctave(clefs, 0), firstOctave(clefs, 1)]).toEqual([60, 36]);
    expect(firstOctave(sheetOf('C4 |]', 'M:4/4\nL:1/4\nK:C clef=treble-8'), 0)).toBe(48);
  });

  it('are the chords of the key, home first', () => {
    const chords = (key: string) => chordsOfKey(sheetOf('C4 |]', `M:4/4\nL:1/4\nK:${key}`), 0);
    expect(chords('C')).toEqual(['C', 'F', 'G', 'G7', 'Am', 'Dm', 'Em']);
    expect(chords('Am')).toEqual(['Am', 'Dm', 'Em', 'E7', 'C', 'F', 'G']);
    expect(chords('Bb')).toEqual(['Bb', 'Eb', 'F', 'F7', 'Gm', 'Cm', 'Dm']);
    expect(chords('E')).toEqual(['E', 'A', 'B', 'B7', 'C#m', 'F#m', 'G#m']);
    // The same seven notes with another home: a folk tune in D that has no sharps, and others.
    expect(chords('Ddor')).toEqual(['Dm', 'Am', 'Em', 'E7', 'C', 'F', 'G']);
    expect(chords('Gmix')).toEqual(['G', 'C', 'F', 'G7', 'Am', 'Dm', 'Em']);
    expect([chords('Flyd')[0], chords('Ephr')[0]]).toEqual(['F', 'Em']);
    const changed = sheetOf('C4 | [K:G] G4 |]');
    expect(chordsOfKey(changed, 1)[0]).toBe('G');
  });

  it('are the chords the page has already, the most used first', () => {
    expect(chordsUsed(sheetOf('"C"C "F"D "C"E "G7"F | "C"G "F"A2 z |]'))).toEqual(['C', 'F', 'G7']);
    expect(chordsUsed(sheetOf('C4 |]'))).toEqual([]);
  });

  it('go from syllable to syllable over rests and notes that are only held', () => {
    const sheet = sheetOf('C z D2- | D2 E2 |]');
    expect(nextToSing(sheet, at(0, 0))).toEqual(at(0, 2));
    expect(nextToSing(sheet, at(0, 2))).toEqual(at(1, 1));
    expect(nextToSing(sheet, at(1, 1))).toBeNull();
    expect(nextToSing(sheet, at(1, 1), -1)).toEqual(at(0, 2));
    expect(nextToSing(sheet, at(0, 0), -1)).toBeNull();
  });

  it('name a shape as a musician would', () => {
    expect(shapeName({ base: 4, dots: 0 })).toBe('quarter note');
    expect(shapeName({ base: 8, dots: 1 })).toBe('dotted eighth note');
    expect(shapeName({ base: 2, dots: 2 }, true)).toBe('double-dotted half rest');
  });
});

describe('a page with a hole in it', () => {
  it('is shown with room where a bar is empty, and with nothing in it to pick', () => {
    const whole = long(3);
    const hole: Sheet = {
      ...whole,
      bars: [whole.bars[0]!, { id: 77, voices: [[]] }, whole.bars[2]!],
    };
    const view = pageView({ ...penAtEnd(hole), writes: false }, 0);
    expect(view.notes.filter((note) => note.at.bar === 1)).toEqual([]);
    expect(sounding(readAbc(view.abc))).toHaveLength(5);
  });
});
