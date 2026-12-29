import { describe, expect, it } from 'vitest';
import { FileTrouble, namesOf, partnersOf, songOf } from '../src/engine/files/filesong';
import { readMidi } from '../src/engine/files/midi';
import { MidiError, isMidi, parseMidi } from '../src/engine/files/midifile';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { TICKS_PER_QUARTER as Q } from '../src/engine/score/score';
import {
  barLength,
  eventTicks,
  signatureOf,
  sounding,
  type Sheet,
} from '../src/engine/score/sheet';
import { meta, midiFile, midiOf, named, track, type Happening, type Take } from './helpers/midi';
import { madeUpSheet } from './helpers/sheets';

const near = (ticks: number) => Math.round(ticks / 80);
/** The notes of a sheet counted from its first one, with how long each is held. */
function played(sheet: Sheet): Map<string, number[]> {
  const notes = sounding(sheet);
  const first = Math.min(...notes.map((n) => n.start));
  /** Notes with a dot above them are held for half their time. */
  const short = new Set<string>();
  sheet.voices.forEach((_, v) => {
    let start = 0;
    for (const bar of sheet.bars) {
      let at = start;
      for (const event of bar.voices[v]!) {
        if (event.signs === '.') short.add(`${v} ${near(at)}`);
        at += eventTicks(event);
      }
      start += barLength(bar);
    }
  });
  const out = new Map<string, number[]>();
  for (const n of notes) {
    const id = `${near(n.start - first)} ${n.midi}`;
    const held = short.has(`${n.voice} ${near(n.start)}`) ? n.dur / 2 : n.dur;
    out.set(id, [...(out.get(id) ?? []), held]);
  }
  return out;
}
/** How many of the notes of one sheet another one has at the same place, and how many of those as long. */
function kept(before: Sheet, after: Sheet): { places: number; lengths: number } {
  const a = played(before);
  const b = played(after);
  const places = [...a].filter(([id]) => b.has(id));
  const lengths = places.filter(([id, durs]) =>
    durs.some((d) => b.get(id)!.some((o) => Math.abs(o - d) <= 90)),
  );
  return { places: places.length / a.size, lengths: lengths.length / a.size };
}
const shapes = (sheet: Sheet, v = 0) =>
  sheet.bars.map((bar) =>
    bar.voices[v]!.map(
      (e) =>
        `${e.grace ? `{${e.grace.map((p) => p.letter).join('')}}` : ''}${e.pitches.length ? e.pitches.map((p) => `${p.letter}${p.alter > 0 ? '#' : p.alter < 0 ? 'b' : ''}${p.tie ? '~' : ''}`).join('') : e.unseen ? 'x' : 'z'}${Number((eventTicks(e) / Q).toFixed(2))}`,
    ).join(' '),
  );
const tune = (abc: string, meter = '4/4') =>
  readAbc(`X:1\nT:Test\nM:${meter}\nL:1/4\nQ:1/4=100\n${abc}`);
const read = (sheet: Sheet, take: Take = {}) => readMidi(midiOf(sheet, take));

describe('the bytes of a MIDI file', () => {
  const on = (at: number, midi: number, channel = 0): Happening => ({
    at,
    bytes: [0x90 | channel, midi, 64],
    rank: 2,
  });
  const off = (at: number, midi: number, channel = 0): Happening => ({
    at,
    bytes: [0x80 | channel, midi, 0],
    rank: 1,
  });

  it('are read with every kind of event in between', () => {
    const file = parseMidi(
      midiFile([
        track([
          { at: 0, bytes: named('Song') },
          { at: 0, bytes: [0xf0, 3, 1, 2, 0xf7] },
          { at: 0, bytes: [0xb0, 7, 100] },
          { at: 0, bytes: [0xc0, 40] },
          { at: 0, bytes: [0xd0, 9] },
          { at: 0, bytes: [0xe0, 1, 2] },
          { at: 0, bytes: [0xa0, 60, 2] },
          { at: 0, bytes: meta(0x51, [0x0b, 0x71, 0xb0]) },
          { at: 0, bytes: meta(0x58, [6, 3, 36, 8]) },
          { at: 0, bytes: meta(0x59, [253, 1]) },
          {
            at: 0,
            bytes: meta(
              0x7f,
              Array.from({ length: 200 }, () => 5),
            ),
          },
          on(0, 60),
          off(480, 60),
          on(480, 60),
          { at: 1000, bytes: [0x90, 60, 0], rank: 1 },
          { at: 480, bytes: meta(5, [...new TextEncoder().encode('là')]) },
        ]),
      ]),
    );
    expect(file).toMatchObject({
      perQuarter: 480,
      tempos: [{ at: 0, perMinute: 80 }],
      meters: [{ at: 0, num: 6, den: 8 }],
      keys: [{ at: 0, fifths: -3, isMinor: true }],
    });
    const [only] = file.tracks;
    expect(only!.name).toBe('Song');
    expect(only!.programs).toEqual(new Map([[0, 40]]));
    expect(only!.notes).toEqual([
      { channel: 0, midi: 60, start: 0, end: 480, force: 64 },
      { channel: 0, midi: 60, start: 480, end: 1000, force: 64 },
    ]);
    expect(only!.words).toEqual([{ at: 480, text: 'là' }]);
  });

  it('may have every key there is, and none beyond', () => {
    const keysIn = (...says: number[]) =>
      parseMidi(
        midiFile([
          track([
            ...says.map((sharps, i): Happening => ({ at: i, bytes: meta(0x59, [sharps, 0]) })),
            on(0, 60),
            off(480, 60),
          ]),
        ]),
      ).keys.map((key) => key.fifths);
    expect(keysIn(7, 256 - 7, 0)).toEqual([7, -7, 0]);
    expect(keysIn(8, 256 - 8, 100)).toEqual([]);
  });

  it('may be wrapped in another kind of file, count in frames of a film, or break off', () => {
    const data = midiOf(tune('K:C\nc d e f |'));
    const wrapped = Uint8Array.from([...new TextEncoder().encode('RIFF1234RMIDdata5678'), ...data]);
    expect(isMidi(wrapped)).toBe(true);
    expect(parseMidi(wrapped).tracks).toHaveLength(2);
    // 25 frames a second, 40 ticks a frame: half a second has 500.
    const film = data.slice();
    film[12] = 256 - 25;
    film[13] = 40;
    expect(parseMidi(film).perQuarter).toBe(500);
    expect(isMidi(new TextEncoder().encode('X:1\nK:C\n'))).toBe(false);
    expect(() => parseMidi(data.slice(0, 10))).toThrow(MidiError);
    // Broken off in the middle: what is there is read, and a key that is down sounds to the end.
    const cut = parseMidi(data.slice(0, data.length - 12));
    expect(cut.tracks[1]!.notes.length).toBeGreaterThan(1);
  });

  it('must have notes other than drums in them', () => {
    const drums = midiFile([track([on(0, 38, 9), off(100, 38, 9)])]);
    expect(() => readMidi(drums)).toThrow(/only drums/);
    expect(() => readMidi(midiFile([track([])]))).toThrow(FileTrouble);
    const both = readMidi(
      midiFile([track([on(0, 38, 9), off(100, 38, 9), on(0, 60), off(480, 60)])]),
    );
    // The drums are no part of the page, and they are kept: which drum, where in its bar, how hard.
    expect(both.parts).toHaveLength(1);
    expect(both.remarks.join(' ')).not.toMatch(/drum/i);
    expect(both.sheet.bars[0]!.drums).toEqual([{ at: 0, key: 38, loud: 64 }]);
  });
});

/** Made-up sheets with triplets only where a page would have them. */
const sheets = Array.from({ length: 200 }, (_, i) => madeUpSheet(i + 1, { onBeat: true })).filter(
  (s) => sounding(s).length > 0,
);

describe('a file that is exactly in time', () => {
  it('comes back with every note in its place', () => {
    let places = 0;
    let lengths = 0;
    let bars = 0;
    for (const sheet of sheets) {
      const back = read(sheet).sheet;
      const share = kept(sheet, back);
      places += share.places / sheets.length;
      lengths += share.lengths / sheets.length;
      const lines = (s: Sheet) => {
        const first = Math.min(...sounding(s).map((n) => n.start));
        let at = -first;
        return s.bars.map((bar) => near((at += barLength(bar)))).filter((x) => x > 0);
      };
      const wanted = new Set(lines(sheet));
      if (lines(back).every((x) => wanted.has(x))) bars += 1;
    }
    // They are stranger than anything somebody would print: of 60 printed pieces all notes came
    // back. Where chance has put its long notes, bars are now and then taken to begin later.
    expect(places).toBeGreaterThan(0.99);
    expect(lengths).toBeGreaterThan(0.9);
    expect(bars / sheets.length).toBeGreaterThan(0.97);
  });

  it('is written as somebody would write it', () => {
    const page = tune(
      'K:F\nA | c>c (3c/2d/2c/2 A | F2 z A/2B/2 | c c/4d/4c/4d/4 (3:2:3e d c | (5:4:5c/4d/4e/4f/4g/4 a- a3/2 z/2 | f4 |',
    );
    expect(shapes(read(page).sheet)).toEqual(shapes(page));
    const six = tune('K:Em\nL:1/8\nE | E2 F G2 A | B3- B2 c | d>cB A/2G/2F/2E/2D | E6 |', '6/8');
    expect(shapes(read(six).sheet)).toEqual(shapes(six));
  });

  it('has its notes before the first full bar, however the file says it', () => {
    const song = tune('K:G\nD | G2 B d | g3 d | e2 c A | G3 F | G2 B d | g3 B | c2 A F | G4 |');
    for (const pickup of ['signature', 'rests'] as const) {
      const back = read(song, { pickup, wait: pickup === 'rests' ? 2 : 0 });
      expect(shapes(back.sheet), pickup).toEqual(shapes(song));
      expect(back.lines, pickup).toEqual({ before: 1, step: 1, full: 4 });
    }
  });

  it('is asked for its bars where it does not say, and does as it is told', () => {
    const verse = [
      '[V:1] D | G3 B | A3 c | B2 A2 | G3 |',
      '[V:2] z | G,,4 | D,,4 | G,,2 D,,2 | G,,3 |',
    ].join('\n');
    const long = tune(
      `%%score 1 | 2\nK:G\nV:1 clef=treble\nV:2 clef=bass\n${Array(4).fill(verse).join('\n')}`,
    );
    const found = read(long, { pickup: 'unsaid' });
    expect(found.lines!.before).toBe(1);
    expect(found.remarks.join()).toContain('first full bar');
    const plain = tune('K:C\nc4 | G4 | A4 | E4 | F4 | C4 | F4 | G4 |');
    expect(read(plain).lines!.before).toBe(0);
    const told = readMidi(midiOf(plain), { pickup: 2 });
    expect(shapes(told.sheet).slice(0, 3)).toEqual(['C~2', 'C2 G~2', 'G2 A~2']);
    expect(told.lines!.before).toBe(2);
  });

  it('is believed before the library is, where it says how long its first bar is', () => {
    const song = tune('K:G\nD | G2 B d | g3 d | e2 c A | G4 |');
    expect(shapes(readMidi(midiOf(song), { pickup: 0 }).sheet)).toEqual(shapes(song));
    // Five beats and six in turn are two time signatures, and no short beginning.
    const turns = tune(
      'K:Bb\nG F B c/2f/2 d | [M:6/4] c/2f/2 d B c G F | [M:5/4] G F B c/2f/2 d | [M:6/4] c4 F2 |',
      '5/4',
    );
    const back = readMidi(midiOf(turns), { pickup: 2 }).sheet;
    expect(back.meter).toEqual({ num: 5, den: 4 });
    expect(shapes(back)).toEqual(shapes(turns));
  });

  it('has its bar lines where a later time signature stands, also behind a silent beat', () => {
    const notes = [60, 62, 64, 65, 67, 69, 71, 72].map((midi, i) => ({
      midi,
      from: 1 + i,
      to: 2 + i,
    }));
    const long = [9, 12, 15, 18].map((from) => ({ midi: 60, from, to: from + 3 }));
    const page = readMidi(
      midiFile([
        track([
          { at: 0, bytes: meta(0x58, [4, 2, 24, 8]) },
          { at: 9 * 480, bytes: meta(0x58, [3, 2, 24, 8]) },
        ]),
        track(
          [...notes, ...long].flatMap(({ midi, from, to }) => [
            { at: from * 480, bytes: [0x90, midi, 80], rank: 2 },
            { at: to * 480, bytes: [0x80, midi, 0], rank: 1 },
          ]),
        ),
      ]),
    ).sheet;
    expect(shapes(page)).toEqual(['C1 D1 E1 F1', 'G1 A1 B1 C1', 'C3', 'C3', 'C3', 'C3']);
  });

  it('begins a bar where the same time signature comes again, and prints it only once', () => {
    const page = readMidi(
      midiFile([
        track([0, 3, 8].map((at) => ({ at: at * 480, bytes: meta(0x58, [3, 2, 24, 8]) }))),
        track(
          [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62].flatMap((midi, at) => [
            { at: at * 480, bytes: [0x90, midi, 80], rank: 2 },
            { at: (at + 1) * 480, bytes: [0x80, midi, 0], rank: 1 },
          ]),
        ),
      ]),
      { pickup: 1 },
    ).sheet;
    expect(shapes(page)).toEqual(['C1 D1 E1', 'F1 G1 A1', 'B1 C1', 'B1 A1 G1', 'F1 E1 D1']);
    expect(page.bars.filter((bar) => bar.meter)).toEqual([]);
  });

  it('counts the beats of a bar that is too short or too long from where they are', () => {
    /** Notes one after the other, in quarters, and where a bar in four quarters begins. */
    const bars = (lengths: readonly number[], signs: readonly number[], first = [4, 2]) => {
      const at = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0) * 480);
      const { sheet } = readMidi(
        midiFile([
          track([
            { at: 0, bytes: meta(0x58, [...first, 24, 8]) },
            ...signs.map((sign) => ({ at: sign * 480, bytes: meta(0x58, [4, 2, 24, 8]) })),
          ]),
          track(
            lengths.flatMap((length, i) => [
              { at: at[i]!, bytes: [0x90, 60 + 2 * (i % 2), 80], rank: 2 },
              { at: at[i]! + length * 480, bytes: [0x80, 60 + 2 * (i % 2), 0], rank: 1 },
            ]),
          ),
        ]),
        { pickup: 0 },
      );
      return /\nK:.*\n(.*) \|\]/.exec(writeSheet(sheet).abc)![1]!.replace(/!\w+!/g, '');
    };
    // A repeated part ends with half a beat to go, and the next one begins with it.
    const repeated = [4, 1, 1, 1, 0.5, 0.5, 2, 2];
    expect(bars(repeated, [7.5, 8])).toBe('C8 | D2 C2 D2 C | D | C4 D4');
    // Three quick notes before the first beat have been typed into the bar.
    expect(bars([0.125, 0.125, 0.125, 2, 2, 2, 2], [4.375])).toBe('C/4D/4C/4 D4 C4 | D4 C4');
    // An upbeat of a thirty-second.
    expect(bars([0.125, 2, 2, 4], [0.125], [1, 5])).toBe('C/4 | D4 C4 | D8');
  });
});

describe('a file that hands have played', () => {
  const song = tune(
    `K:C\n${Array(4).fill('c/2d/2 e/2f/2 g a/2g/2 | c/2d/2 e/2f/2 g2 | a/2g/2 f/2e/2 d c | c4 |').join('\n')}`,
  );

  it('is written as it was meant, though no note is exactly on its beat', () => {
    const page = tune(
      'K:D\nA/2A/2 | d d e e | f3 d | (3g/2f/2e/2 d c B | A2 z A | B/2c/2d/2e/2 f g | a4 | (3f/2e/2d/2 (3e/2d/2c/2 B A | d4 |',
    );
    for (let seed = 1; seed <= 20; seed += 1) {
      const back = read(page, { gate: 0.88, stray: 0.025, seed });
      expect(kept(page, back.sheet), `take ${seed}`).toEqual({ places: 1, lengths: 1 });
    }
  });

  it('is told that rests are a habit where every note is let go early', () => {
    const page = tune('K:C\nc d e f | g2 g2 | a/2a/2a/2a/2 g2 | f2 z2 | e e d d | c4 |');
    for (const gate of [0.95, 0.8, 0.75, 0.6])
      expect(shapes(read(page, { gate }).sheet), `held ${gate}`).toEqual(shapes(page));
  });

  it('is written even where it swings, and the learner is told', () => {
    const back = read(song, { swing: true, gate: 0.9, stray: 0.01 });
    expect(shapes(back.sheet)).toEqual(shapes(song));
    expect(back.remarks.join()).toContain('swing');
    // Real triplets are not swing.
    const thirds = tune(
      'K:C\n(3c/2d/2e/2 (3f/2e/2d/2 (3c/2d/2e/2 (3f/2e/2d/2 | (3c/2d/2e/2 (3f/2e/2d/2 c2 |',
    );
    expect(read(thirds).remarks.join()).not.toContain('swing');
    expect(shapes(read(thirds).sheet)).toEqual(shapes(thirds));
  });

  it('is said to be a guess where there is no beat', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const says = (stray: number) => read(song, { stray, gate: 0.9, seed }).remarks.join();
      expect(says(0.3), `take ${seed}`).toContain('a guess');
      expect(says(0.03), `take ${seed}`).not.toContain('a guess');
    }
  });
});

describe('little notes', () => {
  const at = (from: number, to: number, midi: number): Happening[] => [
    { at: from, bytes: [0x90, midi, 80], rank: 2 },
    { at: to, bytes: [0x80, midi, 0], rank: 1 },
  ];
  const song = (...notes: Happening[][]) => shapes(readMidi(midiFile([track(notes.flat())])).sheet);
  const quarters = (from: number, ...midis: number[]) =>
    midis.flatMap((m, i) => at((from + i) * 480, (from + i + 1) * 480, m));

  it('go before the note they lead to, whether they come before the beat or on it', () => {
    const before = song(
      quarters(0, 60, 62),
      at(960 - 54, 960, 65),
      quarters(2, 64, 60),
      quarters(4, 60, 62, 64, 65),
    );
    expect(before[0]).toBe('C1 D1 {F}E1 C1');
    const onIt = song(
      quarters(0, 60, 62),
      at(960, 1005, 65),
      at(1005, 1440, 64),
      quarters(3, 60),
      quarters(4, 60, 62, 64, 65),
    );
    expect(onIt[0]).toBe('C1 D1 {F}E1 C1');
    const two = song(
      quarters(0, 60, 62),
      at(906, 933, 65),
      at(933, 960, 67),
      quarters(2, 64, 60),
      quarters(4, 60, 62, 64, 65),
    );
    expect(two[0]).toBe('C1 D1 {FG}E1 C1');
  });

  describe('as LilyPond writes them', () => {
    /** Notes one after the other from a place on, each so many quarter notes long. */
    const row = (from: number, long: number, keys: readonly number[]) =>
      keys.flatMap((key, i) => at((from + i * long) * 480, (from + (i + 1) * long) * 480, key));
    /** Bars in which nothing is unusual: a file is known by most of its notes. */
    const plain = Array.from({ length: 6 }, (_, bar) => quarters(4 + bar * 4, 60, 62, 64, 65));
    const LITTLE = 9 / 40 / 8;

    it('are three before a chord, or a row of eighteen', () => {
      const three = song(
        at(0, (2 - 3 * LITTLE) * 480, 60),
        row(2 - 3 * LITTLE, LITTLE, [62, 64, 65]),
        [60, 64, 67].flatMap((key) => at(960, 1920, key)),
        ...plain,
      );
      expect(three[0]).toBe('C2 {DEF}CEG2');
      const many = Array.from({ length: 18 }, (_, i) => 60 + i);
      const long = readMidi(
        midiFile([
          track(
            [
              at(0, (2 - 9 * LITTLE) * 480, 60),
              row(2 - 9 * LITTLE, LITTLE / 2, many),
              at(960, 1920, 84),
              ...plain,
            ].flat(),
          ),
        ]),
      );
      const [first] = long.sheet.bars[0]!.voices;
      expect(first!.map((event) => event.grace?.length ?? 0)).toEqual([0, 18]);
    });

    it('push nothing that comes after them out of its place', () => {
      const late = Array.from({ length: 6 }, (_, bar) =>
        row(4 + bar * 4 + LITTLE, 1, [60, 62, 64, 65]),
      );
      expect(song(quarters(0, 60, 62, 64, 65), ...late)).toEqual(Array(7).fill('C1 D1 E1 F1'));
    });

    it('come before the first bar where the file says that it begins after them', () => {
      // They last a twelfth of a quarter in all, so every note behind them might be meant as it stands.
      const first = { at: 40, bytes: meta(0x58, [4, 2, 24, 8]) };
      const late = Array.from({ length: 7 }, (_, bar) =>
        row(1 / 12 + bar * 4, 1, [60, 62, 64, 65]),
      );
      const little = [at(0, 13, 67), at(13, 26, 69), at(26, 40, 71)];
      expect(song([first], ...little, ...late)).toEqual([
        '{GAB}C1 D1 E1 F1',
        ...Array(6).fill('C1 D1 E1 F1'),
      ]);
    });

    it('are no hand that plays freely, however many there are, and a sign may stand above a rest', () => {
      const words = (text: string) => [...new TextEncoder().encode(text)];
      const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const notes = beats.flatMap((beat) => [
        ...row(beat - LITTLE, LITTLE, beat > 0 ? [62] : []),
        ...row(beat, 1 - LITTLE, [60]),
      ]);
      const own = [
        { at: 0, bytes: meta(1, words('LilyPond 2.24.3')) },
        { at: 0, bytes: meta(0x7f, [0x7d, ...words('typed')]) },
        { at: 11 * 480, bytes: meta(0x7f, [0x7d, ...words('rest 1/4 fermata')]) },
      ];
      const { sheet, remarks } = readMidi(midiFile([track([...notes, ...own])]), {
        lacks: 'The solo.',
      });
      expect(shapes(sheet)).toEqual([
        'C1 {D}C1 {D}C1 {D}C1',
        '{D}C1 {D}C1 {D}C1 {D}C1',
        '{D}C1 {D}C1 {D}C1 z1',
      ]);
      expect(sheet.bars[2]!.voices[0]!.map(({ signs }) => signs)).toEqual([
        ...Array(3).fill(undefined),
        '!fermata!',
      ]);
      expect(remarks).toEqual(['The solo.', expect.stringContaining('does not say its key')]);
    });
  });
});

it('writes nine notes in a beat as nine, and gives a last note its bar, however short it is', () => {
  const step = 1 / 9;
  const happenings = [
    ...[60, 62, 64, 65, 60, 62, 64].map((key, i) => ({ key, at: i, long: 1 })),
    ...Array.from({ length: 9 }, (_, i) => ({ key: 60 + i, at: 7 + i * step, long: step })),
    { key: 72, at: 8, long: 1 / 32 },
  ].flatMap(({ key, at, long }) => [
    { at: at * 480, bytes: [0x90, key, 80], rank: 2 },
    { at: (at + long) * 480, bytes: [0x80, key, 0], rank: 1 },
  ]);
  const { sheet } = readMidi(midiFile([track(happenings)]));
  const [, second, last] = sheet.bars.map((bar) => bar.voices[0]!);
  expect(second!.slice(3).map(({ tuplet }) => tuplet)).toEqual(Array(9).fill({ n: 9, of: 8 }));
  expect(last![0]!.pitches).toHaveLength(1);
});

describe('who plays what', () => {
  const pages = {
    hands: tune(
      '%%score {1 | 2}\nK:C\nV:1 clef=treble\nV:2 clef=bass\n[V:1] e2 d2 | c2 d2 | e2 g2 | c4 |\n[V:2] C, [E,G,] C, [E,G,] | A,, [E,A,] F,, [F,A,] | C, [E,G,] G,, [D,G,] | [C,E,G,]4 |',
    ),
  };

  it('parts the two hands where a file has both in one, and joins them where each has its own', () => {
    // The writer gives every voice a channel of its own: still they are one piano.
    const back = read(pages.hands, { oneTrack: true });
    expect(back.parts).toEqual([{ name: 'Piano', voices: [0, 1] }]);
    expect(namesOf(back)).toEqual(['Piano, right hand', 'Piano, left hand']);
    expect(partnersOf(back)).toEqual([1]);
    const one = midiFile([
      track(
        sounding(pages.hands).flatMap((n): Happening[] => [
          { at: (n.start / Q) * 480, bytes: [0x90, n.midi, 80], rank: 2 },
          { at: ((n.start + n.dur) / Q) * 480, bytes: [0x80, n.midi, 0], rank: 1 },
        ]),
      ),
    ]);
    const { sheet, parts } = readMidi(one);
    expect(parts).toEqual([{ name: 'Piano', voices: [0, 1] }]);
    expect(sheet.voices.map((v) => [v.staff, v.clef])).toEqual([
      [0, 'treble'],
      [1, 'bass'],
    ]);
    expect(shapes(sheet, 0)).toEqual(shapes(pages.hands, 0));
    expect(shapes(sheet, 1)).toEqual(shapes(pages.hands, 1));
  });

  it('leaves a tune on one staff that leaps far, for it is one line all the same', () => {
    const far = tune("K:C\nC, G, E c | g C, e' c | G, e C, g | c4 |");
    const { sheet, parts } = read(far);
    expect(parts.map((p) => p.voices)).toEqual([[0]]);
    expect(shapes(sheet)).toEqual(shapes(far));
  });

  it('leaves each part for strings on one staff where several play, though one of them plays high and low at once', () => {
    const strings = tune(
      '%%score 1 | 2 | 3 | 4\nK:C\nV:1\nV:2\nV:3\nV:4 clef=bass\n[V:1] c d e f | g4 |\n[V:2] E F G A | B4 |\n[V:3] [C,G,] [C,e] [D,f] [G,g] | [C,G,e]4 |\n[V:4] C, D, E, F, | G,4 |',
    );
    const { sheet, parts } = read(strings, { programs: [48, 48, 48, 48] });
    expect(parts).toHaveLength(4);
    expect(new Set(sheet.voices.map(({ staff }) => staff)).size).toBe(4);
  });

  it('gives the tune a line of its own above the chords under it, and leaves chords whole elsewhere', () => {
    const thick = tune('K:C\n[EGc]2 [FAd]2 | [GBe]2 [GBd]2 | [EGc] [EGc] [FAd] [FAd] | [EGc]4 |');
    const back = read(thick);
    expect(back.parts[0]!.voices).toEqual([0, 1]);
    expect(shapes(songOf(back))).toEqual(['C2 D2', 'E2 D2', 'C1 C1 D1 D1', 'C4']);
    expect(shapes(songOf(back, 0, partnersOf(back)), 1)[0]).toBe('EG2 FA2');
    const song = tune(
      '%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=treble\n[V:1] c d e f | g2 e2 | f e d c | c4 |\nw: a b c d e f g h i j k\n[V:2] [CE]2 [DF]2 | [EG]4 | [DF]2 [B,D]2 | [CE]4 |',
    );
    const two = read(song);
    expect(two.tune).toBe(0);
    expect(two.sheet.voices).toHaveLength(2);
    expect(shapes(two.sheet, 1)).toEqual(shapes(song, 1));
  });

  it('hears a triangle in what stands on a staff with all its notes on one key', () => {
    const quarters = (channel: number, ...keys: number[]) =>
      keys.flatMap((key, i) => [
        { at: i * 480, bytes: [0x90 | channel, key, 80], rank: 2 },
        { at: i * 480 + 240, bytes: [0x80 | channel, key, 0], rank: 1 },
      ]);
    const tune = [72, 74, 76, 74, 72, 74, 76, 74];
    const part = (name: string, channel: number, ...keys: number[]) =>
      track([{ at: 0, bytes: named(name) }, ...quarters(channel, ...keys)]);
    const strokes = (song: ReturnType<typeof readMidi>) =>
      song.sheet.bars.map((bar) => bar.drums?.map(({ at, key }) => [at / Q, key]) ?? []);
    const violin = part('Violin', 0, ...tune);
    // (Two staves of a score may have the same one: it is struck once.)
    const song = readMidi(
      midiFile([violin, part('Triangle', 1, ...Array(8).fill(72)), part('Triangle', 2, 72, 72)]),
    );
    expect(song.parts.map(({ name }) => name)).toEqual(['Violin']);
    expect(strokes(song)).toEqual(Array(2).fill([0, 1, 2, 3].map((at) => [at, 81])));
    // Where only the library says that there is a drum, a few notes on one key are not enough.
    const drum = (count: number) =>
      readMidi(midiFile([violin, part('down', 1, ...Array(count).fill(60))]), {
        forWhat: 'Violin and Drum',
      });
    expect(strokes(drum(8))[0]!.map(([, key]) => key)).toEqual([36, 36, 36, 36]);
    expect(drum(3).parts).toHaveLength(2);
  });

  it('writes a guitar in its own clef and knows instruments by their numbers', () => {
    const song = tune('K:G\nG, B, D G | B2 G2 |');
    const back = read(song, { programs: [25] });
    expect(back.sheet.voices[0]!.clef).toBe('treble-8');
    expect(back.parts[0]!.name).toBe('Guitar');
    expect(sounding(back.sheet).map((n) => n.midi)).toEqual(sounding(song).map((n) => n.midi));
    expect(read(song, { names: ['Lead vocal'] }).parts[0]!.name).toBe('Lead vocal');
    expect(read(song, { names: ['Track 3'], programs: [73] }).parts[0]!.name).toBe('Flute');
  });

  it('knows the hands of a keyboard by what people call them, and leaves two singers alone', () => {
    const called = (names: string[], programs?: number[]) =>
      namesOf(read(pages.hands, { names, ...(programs ? { programs } : {}) }));
    const hands = ['Piano, right hand', 'Piano, left hand'];
    for (const names of [
      ['right:', 'left:'],
      ['Staff_pfUpper:', 'Staff_pfLower:'],
      ['derecha:', 'izquierda:'],
      ['staffu:', 'staffl:'],
      ['', ''],
    ])
      expect(called(names)).toEqual(hands);
    expect(called(['upper', 'lower'], [19, 19])).toEqual(['Organ, right hand', 'Organ, left hand']);
    // An organ's row of pipes that sounds the same notes once more is nothing to play.
    const rows = [...pages.hands.voices.keys(), 0];
    const twice = {
      ...pages.hands,
      voices: rows.map((v) => pages.hands.voices[v]!),
      bars: pages.hands.bars.map((bar) => ({ ...bar, voices: rows.map((v) => bar.voices[v]!) })),
    };
    expect(namesOf(read(twice, { programs: [19, 19, 19] }))).toHaveLength(2);
    expect(namesOf(read(twice, { programs: [40, 40, 40] }))).toHaveLength(3);
    // Two that play something else, or have names of their own, are two. Each is called after
    // whoever plays it: notes too low for a violin are a cello's.
    expect(called(['', ''], [73, 40])).toEqual(['Flute', 'Cello']);
    expect(called(['five:', 'seven:'], [69, 47])).toEqual(['English horn (oboe)', 'Kettledrums']);
    expect(called(['', ''], [48, 61])).toEqual(['Violin', 'Trombone']);
    expect(called(['Flute', 'Cembalo'])).toEqual(['Flute', 'Harpsichord']);
    // The lower one first is no pair of hands that anybody would write.
    expect(read(pages.hands, { names: ['left', 'right'] }).parts).toHaveLength(2);
  });

  it('gives each singer of a choir the words that come in its turn', () => {
    const song = tune(
      "%%score 1 | 2\nK:C\nV:1 clef=treble\nV:2 clef=treble\n[V:1] g a b c' | c'4 |\nw: high up in the sky\n[V:2] c d e f | e4 |\nw: down in the dark deep",
    );
    const line = (v: number, name: string) =>
      track([
        { at: 0, bytes: named(name) },
        ...sounding(song)
          .filter((n) => n.voice === v)
          .flatMap((n): Happening[] => [
            { at: (n.start / Q) * 480, bytes: [0x90 + v, n.midi, 80], rank: 2 },
            { at: ((n.start + n.dur) / Q) * 480, bytes: [0x80 + v, n.midi, 0], rank: 1 },
          ]),
      ]);
    const said = (words: string) =>
      track(
        words.split(' ').map((word, i): Happening => ({
          at: i * 480,
          bytes: meta(5, [...new TextEncoder().encode(`${word} `)]),
        })),
      );
    // As LilyPond writes a choir: the voices first, then the words of each.
    const choir = readMidi(
      midiFile([
        line(0, ':soprano'),
        line(1, ':alto'),
        said('high up in the sky'),
        said('down in the dark deep'),
      ]),
    );
    const words = choir.sheet.voices.map((_, v) =>
      choir.sheet.bars.flatMap((b) => b.voices[v]!.map((e) => e.word ?? '')).join(' '),
    );
    expect(words).toEqual(['high up in the sky', 'down in the dark deep']);
    expect(namesOf(choir)).toEqual(['Soprano', 'Alto']);
    expect([choir.tune, partnersOf(choir)]).toEqual([0, []]);
  });

  it('puts words under the notes they are sung on, whichever track they are in', () => {
    const song = tune('K:C\nc d e f | g2 g2 |\nw: Lit-tle song of mine to sing');
    const words = (s: Sheet) =>
      s.bars.flatMap((b) =>
        b.voices[0]!.map((e) => (e.word ? e.word + (e.joined ? '-' : '') : '')),
      );
    expect(words(read(song).sheet)).toEqual(['Lit-', 'tle', 'song', 'of', 'mine', 'to']);
    // As files for singing along have them: in a track of their own, a space before each new word.
    const line = track(
      sounding(song).flatMap((n): Happening[] => [
        { at: (n.start / Q) * 480, bytes: [0x91, n.midi, 80], rank: 2 },
        { at: ((n.start + n.dur) / Q) * 480, bytes: [0x81, n.midi, 0], rank: 1 },
      ]),
    );
    const bass = track([
      { at: 0, bytes: [0x92, 36, 80] },
      { at: 3840, bytes: [0x82, 36, 0] },
    ]);
    const sing = (said: string[], kind = 1) => {
      const text = track(
        said
          .map((t, i): Happening => ({
            at: [0, 480, 960, 1440, 1920, 2880][i]!,
            bytes: meta(kind, [...new TextEncoder().encode(t)]),
          }))
          .concat({ at: 0, bytes: named('Words') }),
      );
      return readMidi(midiFile([text, bass, line]));
    };
    const sung = sing(['\\Lit', 'tle', ' song', ' of', '/mine', ' to']);
    expect(words(songOf(sung))).toEqual(['Lit-', 'tle', 'song', 'of', 'mine', 'to']);
    expect(sung.tune).toBe(1);
    // Elsewhere one space says nothing about where the other words end.
    const typed = sing(['Lit', 'tle', 'song ', 'of', 'mine', 'to'], 5);
    expect(words(songOf(typed))).toEqual(['Lit', 'tle', 'song', 'of', 'mine', 'to']);
    // Nor does one that is all there is, under a note on which the last word goes on.
    const held = sing(['one', ' ', 'song', ' ', 'of', 'mine'], 5);
    expect(words(songOf(held))).toEqual(['one', '', 'song', '', 'of', 'mine']);
  });
});

describe('strings that are plucked', () => {
  /** A stroke of the thumb, and three quick ones of the fingers above it, over a bass that rings for the whole bar. */
  const tremolo = (bars: number): Happening[] => {
    const note = (at: number, long: number, key: number): Happening[] => [
      { at: at * 480, bytes: [0x90, key, 80], rank: 2 },
      { at: (at + long) * 480, bytes: [0x80, key, 0], rank: 1 },
    ];
    return Array.from({ length: bars }, (_, bar) => [
      ...note(3 * bar, 3, 45),
      ...[0, 1, 2, 3, 4, 5].flatMap((half) => [
        ...(half ? note(3 * bar + half / 2, 0.5, [52, 57, 60][half % 3]!) : []),
        ...[1, 2, 3].flatMap((i) => note(3 * bar + half / 2 + i / 8, 1 / 8, 76)),
      ]),
    ]).flat();
  };
  const guitar: Happening[] = [
    { at: 0, bytes: meta(0x58, [3, 2, 24, 8]) },
    { at: 0, bytes: [0xc0, 24] },
  ];

  it('go on sounding under what is struck above them, and stand on the page as voices of their own', () => {
    const { sheet } = readMidi(midiFile([track([...guitar, ...tremolo(4)])]), {
      forWhat: 'Guitar',
    });
    expect(sheet.voices.map((v) => v.staff)).toEqual([0, 0, 0]);
    const long = (key: number) => [
      ...new Set(sounding(sheet).flatMap((n) => (n.midi === key ? [n.dur / Q] : []))),
    ];
    expect([45, 52, 57, 60, 76].map(long)).toEqual([[3], [0.5], [0.5], [0.5], [1 / 8]]);
    // Where the thumb strikes, no rest is printed for the fingers.
    expect(shapes(sheet)[0]).toMatch(/^x0.13 E0.13 E0.13 E0.13 x0.13 /);
    expect(shapes(sheet, 1)[0]).toBe('A3');
  });

  it('are one guitar where its file has a track for each voice', () => {
    const all = tremolo(4);
    const [low, high] = [
      (e: Happening) => e.bytes[1]! < 60,
      (e: Happening) => e.bytes[1]! >= 60,
    ].map((which) => track([...guitar, ...all.filter(which)]));
    const read = (forWhat: string) => readMidi(midiFile([low!, high!]), { forWhat });
    expect(read('Guitar').parts).toHaveLength(1);
    expect(read('2 Guitars').parts).toHaveLength(2);
  });
});

describe('the key', () => {
  it('may change on the way, and is believed where each of them fits its own stretch', () => {
    const scale = (from: number, steps: readonly number[]) =>
      [...steps, ...[...steps].reverse()].flatMap((step, i): Happening[] => [
        { at: (from + i) * 480, bytes: [0x90, 57 + step, 80], rank: 2 },
        { at: (from + i + 1) * 480, bytes: [0x80, 57 + step, 0], rank: 1 },
      ]);
    const its = track([
      { at: 0, bytes: meta(0x59, [0, 1]) },
      ...scale(0, [0, 2, 3, 5, 7, 8, 10, 12]),
      { at: 16 * 480, bytes: meta(0x59, [3, 0]) },
      ...scale(16, [0, 2, 4, 5, 7, 9, 11, 12]),
      ...scale(32, [0, 2, 4, 5, 7, 9, 11, 12]),
      ...scale(48, [0, 2, 4, 5, 7, 9, 11, 12]),
    ]);
    const { sheet, remarks } = readMidi(midiFile([its]));
    expect(remarks.join()).not.toMatch(/key/);
    expect([sheet.key, ...sheet.bars.flatMap((bar) => bar.key ?? [])].map(signatureOf)).toEqual([
      0, 3,
    ]);
  });

  const song = tune(
    'K:Bb\n%%score 1 | 2\nV:1 clef=treble\nV:2 clef=bass\n[V:1] B2 c d | e2 d2 | c d e c | d4 | f2 e d | c2 B2 | A B c A | B4 |\n[V:2] B,,4 | E,4 | F,4 | B,,4 | B,,4 | E,4 | F,,4 | B,,4 |',
  );

  it('is found from the notes where the file does not say it, or only seems to', () => {
    for (const key of ['unsaid', 'unset'] as const) {
      const back = read(song, { key });
      expect(signatureOf(back.sheet.key), key).toBe(-2);
      expect(back.sheet.key.mode).toBe('major');
      expect(back.remarks.join()).toMatch(/key/);
      expect(shapes(back.sheet)).toEqual(shapes(song));
    }
    expect(read(song).remarks).toEqual([]);
  });
});
