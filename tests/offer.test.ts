import { describe, expect, it } from 'vitest';
import { type FileSong } from '../src/engine/files/filesong';
import { readSongFile } from '../src/engine/files/read';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { emptySheet, type Sheet, type SheetBar } from '../src/engine/score/sheet';
import { spelledToMidi } from '../src/engine/music/notes';
import { pageLike } from '../src/engine/songs/again';
import { demandsOf, saysOf } from '../src/engine/songs/demands';
import { loadSong } from '../src/engine/songs/library';
import {
  pageOf,
  placesOn,
  readyToAdd,
  toKeep,
  usualPick,
  wholeOf,
} from '../src/engine/songs/offer';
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

describe('what is taken of a file', () => {
  it('is the likeliest tune with whatever the same player plays, until somebody chooses', async () => {
    const pick = usualPick(lied);
    expect(pick).toEqual({ title: 'A made-up song', composer: '', tune: 0 });
    const page = pageOf(lied, { ...pick, title: ' Another name ', composer: ' N. N. ' });
    expect(page).toMatchObject({ title: 'Another name', composer: 'N. N.' });
    expect(page.voices).toHaveLength(1);
    // As a file of one player it comes whole.
    const one = await songIn(bytes(musicXmlOf(readAbc(LIED))));
    const whole = pageOf(one, usualPick(one));
    expect(whole.voices).toHaveLength(4);
    expect(whole.bars).toHaveLength(5);
    expect(toKeep(one, usualPick(one)).others).toBeNull();
  });

  it('has everybody else beside it, with every bar of the piece', () => {
    const { page, others } = toKeep(lied, usualPick(lied));
    expect(page.voices).toHaveLength(1);
    expect(others!.page.voices).toHaveLength(3);
    expect(others!.page.bars).toHaveLength(5);
    // The singer waits for the piano.
    expect([others!.before, others!.after]).toEqual([2, 1]);
  });

  it('leaves out the bars in which somebody waits for the others', () => {
    const alone = pageOf(lied, usualPick(lied));
    expect(body(alone)).toBe('F2 G2 A2 B2 | c8 |]\nw: la lo sa mi | ru');
    // Also where it waits for as long at the end as at the beginning.
    const waits = { ...lied, sheet: { ...lied.sheet, bars: lied.sheet.bars.slice(1) } };
    expect(pageOf(waits, usualPick(waits)).bars).toHaveLength(2);
    // The piano has nothing to wait for.
    expect(pageOf(lied, { ...usualPick(lied), tune: 3 }).bars).toHaveLength(5);
  });

  it('repeats what was repeated, though the sign stood in a bar that is left out', async () => {
    const twice = await songIn(
      bytes(
        'X:1\nT:Twice\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] z4 |: z4 | C D E F | z4 :| G4 | z4 |]\n[V:2] C,4 |: C,4 | C,4 | C,4 :| C,4 | C,4 |]\n',
      ),
    );
    const page = pageOf(twice, { ...usualPick(twice), tune: 0 });
    expect(body(page)).toBe('|: C2 D2 E2 F2 | z8 :| G8 |]');
    // The repeat may end in a bar at the very end.
    const last = await songIn(
      bytes(
        'X:1\nT:Last\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] |: C D E F | z4 :|\n[V:2] |: C,4 | C,4 :|\n',
      ),
    );
    expect(body(pageOf(last, usualPick(last)))).toBe('|: C2 D2 E2 F2 :|');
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

  it('finds a note that sounds on the page that was picked, and says so where it is not on it', async () => {
    const song = await songIn(bytes(LIED));
    const pick = usualPick(song);
    const page = pageOf(song, pick);
    const whole = wholeOf(song);
    const find = placesOn(song, pick);
    let count = 0;
    whole.bars.forEach((bar, b) =>
      bar.voices.forEach((events, voice) =>
        events.forEach((event, e) => {
          const at = find({ voice, bar: b, event: e });
          if (voice >= page.voices.length) return expect(at).toBeNull();
          if (!at || event.pitches.length === 0) return;
          count += 1;
          expect(page.bars[at.bar]!.voices[at.voice]![at.event]!.pitches).toEqual(event.pitches);
        }),
      ),
    );
    expect(count).toBe(5);
    // A part by itself is its own first voice.
    const [other] = song.sheet.voices.flatMap((_, v) => (v === pick.tune ? [] : [v]));
    expect(placesOn(song, pick, [other!])({ voice: 0, bar: 0, event: 0 })).toBeNull();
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

  it('does not count the notes before the first full bar as one', () => {
    expect(demands('G | C D E F | G4 |]').bars).toBe(2);
  });
});

describe('the page that a song was once made of', () => {
  const TUNE = 'C D E F | G2 E2 | A G F E | D4 | E F G A | B2 G2 | c B A G | C4';
  const find = (title: string, ...voices: string[]): FileSong => ({
    ...{ sheet: sheetOf(voices.map((v, i) => `V:${i + 1}\n${v} |]`).join('\n')), marks: [] },
    ...{ parts: voices.map((_, v) => ({ name: '', voices: [v] })), tune: 0, remarks: [] },
  });
  const titled = (song: FileSong, title: string) => ({ ...song, sheet: { ...song.sheet, title } });
  const canon = titled(find('', `${TUNE} | z4`, `z4 | ${TUNE}`), 'A round');
  const once = (body: string, title = 'A round') =>
    loadSong({
      ...{ id: 'x', title, source: '', origin: 'mine' },
      abc: `X:1\nT:${title}\nM:4/4\nL:1/4\nK:C\n${body} |]\n`,
    });

  it('is told by its tune, whatever has been put right in it since', () => {
    // One note was wrong, one bar line, and all of it an octave too high.
    const song = once(TUNE.replace('A G F E', 'A G ^F E').replace('| D4', '| D2 D2').toLowerCase());
    expect(pageLike(song, [canon])).toMatchObject({ page: canon, tune: 0 });
  });

  it('is the voice that it was, where another one plays the same, and the page at its height', () => {
    // What there is of the second voice of the canon is its own, and not the first one's.
    const short = titled(find('', `${TUNE} | C4`, `z4 | ${TUNE}`), 'A round');
    expect(pageLike(once(`z4 | ${TUNE}`), [short])).toMatchObject({ tune: 1 });
    expect(pageLike(once(`${TUNE} | C4`), [short])).toMatchObject({ tune: 0 });
    // A dance that is there twice, the second time for a higher instrument.
    const dance = 'C B, A, G, | F, E, D, C, | E, G, E, G, | C,4';
    const [low, high] = [dance, dance.toLowerCase().replaceAll(',', '')].map((d) =>
      titled(find('', d), 'A round'),
    ) as [FileSong, FileSong];
    expect(pageLike(once(dance), [high, low])!.page).toBe(low);
    expect(pageLike(once('G E G E | C2 C2 | D F A c | G4'), [low, canon])).toBeNull();
  });
});
