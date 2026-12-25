import { describe, expect, it } from 'vitest';
import { namesOf, type FileSong } from '../src/engine/files/filesong';
import { readSongFile } from '../src/engine/files/read';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { emptySheet, type Sheet, type SheetBar } from '../src/engine/score/sheet';
import { spelledToMidi } from '../src/engine/music/notes';
import { demandsOf, saysOf } from '../src/engine/songs/demands';
import { pageOf, readyToAdd, tasteOf, usualPick, wholeOf } from '../src/engine/songs/offer';
import { midiOf } from './helpers/midi';
import { musicXmlOf } from './helpers/musicxml';

// What the learner is shown of a song before it is added: which part is the
// tune, what the page will look like, and what is hard about it.

const bytes = (text: string) => new TextEncoder().encode(text);
const sheetOf = (body: string, head = 'M:4/4\nL:1/4\nK:C') => readAbc(`X:1\n${head}\n${body}\n`);
const body = (sheet: Sheet) =>
  writeSheet(sheet)
    .abc.split('\n')
    .filter((line) => !/^([XTCMLQK]:|%%)/.test(line))
    .join('\n')
    .trim();

/** The one song of a file. */
async function songIn(data: Uint8Array): Promise<FileSong> {
  const contents = await readSongFile(data);
  if (contents.kind !== 'songs') throw new Error('not a song');
  return contents.songs[0]!;
}

/** A singer who waits two bars for the piano and stops a bar before it, over a piano on two staves. */
const LIED = [
  'X:1',
  'T:A made-up song',
  'M:4/4',
  'L:1/4',
  '%%score 1 {(2 3) 4}',
  'K:F',
  'V:1',
  'V:2',
  'V:3',
  'V:4 clef=bass',
  '[V:1] z4 | z4 | F G A B | c4 | z4 |]',
  'w: la lo sa mi ru',
  '[V:2] c A F A | c A F A | c4 | A4 | [Fc]4 |]',
  '[V:3] F4 | F4 | F4 | F4 | z4 |]',
  '[V:4] F,4 | F,4 | F,2 C,2 | F,4 | F,,4 |]',
  '',
].join('\n');

/** The same as a file of two players. */
const lied: FileSong = {
  sheet: readAbc(LIED),
  parts: [
    { name: 'Voice', voices: [0] },
    { name: 'Piano', voices: [1, 2, 3] },
  ],
  marks: [],
  tune: 0,
  remarks: [],
};

describe('the parts of a file', () => {
  it('have names a player understands, and no two the same', () => {
    expect(namesOf(lied)).toEqual([
      'Voice',
      'Piano, right hand, first line',
      'Piano, right hand, second line',
      'Piano, left hand',
    ]);
    const same: FileSong = {
      ...lied,
      parts: [0, 1, 2, 3].map((v) => ({ name: v < 2 ? 'flute' : '', voices: [v] })),
    };
    expect(namesOf(same)).toEqual(['Flute', 'Flute (2)', 'The notes', 'The notes (2)']);
    // An organ has a staff for the feet as well.
    const organ = { ...lied, parts: [{ name: 'Organ', voices: [0, 1, 3] }] };
    expect(namesOf(organ).filter((name) => name !== 'The notes')).toEqual([
      'Organ, staff 1',
      'Organ, staff 2',
      'Organ, staff 3',
    ]);
  });
});

describe('what is taken of a file', () => {
  it('is the likeliest tune with whatever the same player plays, until somebody chooses', async () => {
    const pick = usualPick(lied);
    expect(pick).toMatchObject({ title: 'A made-up song', tune: 0, others: [] });
    // As a file of one player it comes whole.
    const one = await songIn(bytes(musicXmlOf(readAbc(LIED))));
    expect(usualPick(one)).toMatchObject({ tune: 0, others: [1, 2, 3] });
    const whole = pageOf(lied, {
      ...pick,
      others: [1, 2, 3],
      title: ' Another name ',
      composer: ' N. N. ',
    });
    expect(whole).toMatchObject({ title: 'Another name', composer: 'N. N.' });
    expect(whole.voices).toHaveLength(4);
    expect(whole.bars).toHaveLength(5);
  });

  it('leaves out the bars in which somebody waits for a part that does not come along', () => {
    const alone = pageOf(lied, usualPick(lied));
    expect(body(alone)).toBe('F2 G2 A2 B2 | c8 |]\nw: la lo sa mi | ru');
    // Also where it waits for as long at the end as at the beginning.
    const waits = { ...lied, sheet: { ...lied.sheet, bars: lied.sheet.bars.slice(1) } };
    expect(pageOf(waits, usualPick(waits)).bars).toHaveLength(2);
    // With the piano there is something to hear in them.
    expect(pageOf(lied, { ...usualPick(lied), others: [3] }).bars).toHaveLength(5);
    // The left hand by itself, with nothing to wait for.
    expect(pageOf(lied, { ...usualPick(lied), tune: 3, others: [] }).bars).toHaveLength(5);
  });

  it('repeats what was repeated, though the sign stood in a bar that is left out', async () => {
    const twice = await songIn(
      bytes(
        'X:1\nT:Twice\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] z4 |: z4 | C D E F | z4 :| G4 | z4 |]\n[V:2] C,4 |: C,4 | C,4 | C,4 :| C,4 | C,4 |]\n',
      ),
    );
    const page = pageOf(twice, { ...usualPick(twice), tune: 0, others: [] });
    expect(body(page)).toBe('|: C2 D2 E2 F2 | z8 :| G8 |]');
    // The repeat may end in a bar at the very end.
    const last = await songIn(
      bytes(
        'X:1\nT:Last\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] |: C D E F | z4 :|\n[V:2] |: C,4 | C,4 :|\n',
      ),
    );
    expect(body(pageOf(last, { ...usualPick(last), others: [] }))).toBe('|: C2 D2 E2 F2 :|');
    // Where the silence is only that of the second time, it stays.
    const endings = await songIn(
      bytes('X:1\nT:Endings\nM:4/4\nL:1/4\nK:C\n|: C D E F |1 G4 :|2 z4 |]\n'),
    );
    expect(pageOf(endings, usualPick(endings)).bars).toHaveLength(3);
    // What is silent after both of them is not.
    const waits = await songIn(
      bytes('X:1\nT:Waits\nM:4/4\nL:1/4\nK:C\n|: C D E F |1 G4 :|2 A4 | z4 | z4 |]\n'),
    );
    expect(body(pageOf(waits, usualPick(waits)))).toBe('|: C2 D2 E2 F2 |[1 G8 :|[2 A8 |]');
  });

  it('is a page of silence when it is one', () => {
    const bar = (id: number): SheetBar => ({
      id,
      voices: [[{ pitches: [], shape: { base: 1, dots: 0 } }]],
    });
    const silent: FileSong = {
      ...lied,
      sheet: { ...emptySheet(), bars: [bar(1), bar(2)] },
      parts: [{ name: '', voices: [0] }],
    };
    expect(pageOf(silent, usualPick(silent)).bars).toHaveLength(2);
  });

  it('shows a few bars from where the tune begins', () => {
    expect(body(tasteOf(readAbc(LIED), 2))).toBe('F2 G2 A2 B2 | c8 |]\nw: la lo sa mi | ru');
    // No more than that where the tune begins at once.
    expect(tasteOf(sheetOf('C D E F | G4 | A4 | G4 | F4 |]'), 2).bars).toHaveLength(2);
    // Notes before the first full bar come on top.
    const pickup = sheetOf('G | C D E F | G4 | A4 | G4 | F4 |]');
    expect(tasteOf(pickup, 2).bars).toHaveLength(3);
  });

  it('gives the ear everything that is in the file, from its first bar on, the tune in front', async () => {
    const song = await songIn(bytes(LIED));
    const { sheet } = song;
    const usual = wholeOf(song);
    expect(usual.bars).toHaveLength(sheet.bars.length);
    expect(usual.voices).toHaveLength(sheet.voices.length);
    const notes = (one: Sheet, v: number) =>
      one.bars.flatMap((bar) => bar.voices[v]!.flatMap((e) => e.pitches.map(spelledToMidi)));
    expect(notes(usual, 0)).toEqual(notes(sheet, song.tune));
    // Another voice may be the tune: then that one is in front, and still nothing is lost.
    const other = wholeOf(song, 1);
    expect(notes(other, 0)).toEqual(notes(sheet, 1));
    const all = (one: Sheet) => one.voices.flatMap((_, v) => notes(one, v)).sort();
    expect(all(other)).toEqual(all(sheet));
  });

  it('is told apart from what could not be written down', async () => {
    const good = readyToAdd(readAbc(LIED));
    expect(good.lost).toBe(0);
    expect(good.demands.bars).toBe(5);
    expect(readAbc(good.abc).voices).toHaveLength(4);
    const song = await songIn(midiOf(sheetOf('C D E F | G4 |]')));
    expect(readyToAdd(pageOf(song, usualPick(song))).lost).toBe(0);
  });
});

describe('what a tune asks for', () => {
  const demands = (notes: string, head?: string) => demandsOf(sheetOf(notes, head));
  const EASY = 'C D E F | G A G F | E D E C | C4 |]';

  it('is nothing much for a tune under five fingers', () => {
    expect(demands(EASY)).toEqual({ hard: [], bars: 4, low: 60, high: 69, isForLater: false });
    expect(saysOf(demands(EASY))).toBe('You can begin with it now, a few bars at a time.');
  });

  it('is told in words, each thing for itself', () => {
    for (const [notes, head, says] of [
      [
        'C/D/E/F/ C/D/E/F/ | C4 |]',
        'M:4/4\nL:1/4\nQ:1/4=150\nK:C',
        'has quick notes, up to 5 in a second',
      ],
      ["C, G, C G | c g c' e' |]", undefined, 'goes over more than an octave and a half'],
      ['C c C c | C D E F |]', undefined, 'has many wide leaps'],
      ['[CE] [DF] E F | G4 |]', undefined, 'often has several keys at once'],
      ['E F G A | B4 |]', 'M:4/4\nL:1/4\nK:E', 'has four sharps'],
      ['D E F G | A4 |]', 'M:4/4\nL:1/4\nK:Db', 'has five flats'],
      ['C ^C D ^D | E F ^F G |]', undefined, 'has many notes that are not in its key'],
    ] as const) {
      const { hard, isForLater } = demands(notes, head);
      expect(hard, notes).toEqual([says]);
      expect(isForLater, notes).toBe(false);
    }
    expect(demands(`${'C D E F | '.repeat(90)}C4 |]`).hard).toEqual(['is long, with 91 bars']);
    expect(saysOf(demands('E F G A | B4 |]', 'M:4/4\nL:1/4\nK:E'))).toBe(
      'You can begin with it now, a few bars at a time. What is hard about it: it has four sharps.',
    );
  });

  it('is not made of one thing that comes once', () => {
    // One chord at the end of a line, one leap, one note from another key.
    for (const notes of [
      'C D E F | G A G F | E D E C | [CEG]4 |]',
      'C D E F | G c G F | E D E C | C4 |]',
      'C D E F | G ^F G =F | E D E C | C4 |]',
    ])
      expect(demands(notes).hard, notes).toEqual([]);
  });

  it('makes a piece a goal for later when there are two of them, or one is very hard', () => {
    const two = demands('E e E e | E4 |]', 'M:4/4\nL:1/4\nK:E');
    expect(two.isForLater).toBe(true);
    expect(saysOf(two)).toBe(
      'Perhaps a goal for later: it has many wide leaps and has four sharps.',
    );
    expect(demands('C/D/E/F/ C/D/E/F/ | C4 |]', 'M:4/4\nL:1/4\nQ:1/4=200\nK:C').isForLater).toBe(
      true,
    );
    expect(demands(`${'C D E F | '.repeat(170)}C4 |]`).isForLater).toBe(true);
  });

  it('is told from the tune, and not from what is played under it', () => {
    const page = readAbc(LIED);
    expect(demandsOf(page)).toMatchObject({ low: 65, high: 72, hard: [] });
  });

  it('counts the notes a key has: also the raised ones of a minor key, and those of another scale', () => {
    // A minor with F sharp and G sharp on the way up, as it is usual.
    expect(demands('A, B, C D | E ^F ^G A | A G F E | A,4 |]', 'M:4/4\nL:1/4\nK:Am').hard).toEqual(
      [],
    );
    expect(demands('D E F G | A B c d |]', 'M:4/4\nL:1/4\nK:Ddor').hard).toEqual([]);
    expect(demands('A ^G A B | c B A ^G | A ^G A E | A4 |]', 'M:4/4\nL:1/4\nK:Am').hard).toEqual(
      [],
    );
    // In major those two are strangers, and in minor others are.
    const strange = ['has many notes that are not in its key'];
    expect(demands('C D E ^F | ^G E D ^F | C D E C |]').hard).toEqual(strange);
    expect(demands('A, _B, C D | E D C _B, | A, _B, C A, |]', 'M:4/4\nL:1/4\nK:Am').hard).toEqual(
      strange,
    );
    // After a change of key its own notes are the right ones.
    expect(demands('C D E F | [K:E] E F G A | B c d e |]').hard).toEqual([]);
  });

  it('does not count the notes before the first full bar as one', () => {
    expect(demands('G | C D E F | G4 |]').bars).toBe(2);
  });
});
