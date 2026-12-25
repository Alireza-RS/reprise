// Chord sheets as people write them. All of the words are made up for the tests.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartOf, readBook } from '../src/engine/charts/book';
import { barsOf } from '../src/engine/charts/chart';
import {
  chordIn,
  plainName,
  readChordRow,
  readSheet,
  type Sheet,
} from '../src/engine/charts/sheet';

/** Part by part: its name, and each line as its words with the chords between them. */
const told = (sheet: Sheet) =>
  sheet.parts.map(({ name, lines }) => [
    name,
    ...lines.map(({ words, chords }) => {
      let text = '';
      let from = 0;
      for (const { symbol, at } of chords) {
        const place = Math.max(0, at);
        text += `${words.slice(from, place)}${' '.repeat(Math.max(0, place - Math.max(from, words.length)))}[${symbol ?? '-'}]`;
        from = Math.max(from, place);
      }
      return text + words.slice(from);
    }),
  ]);
const chords = (row: string) => readChordRow(row)?.chords.map(({ symbol }) => symbol) ?? null;

describe('a row of chords', () => {
  it('is told from a row of words', () => {
    for (const row of [
      'G',
      'Am  F  C  G',
      'G - D - Em',
      'Bb/D  F#m7b5  C(add9)',
      'Am* F~ (G)',
      'D, A, G',
    ])
      expect(chords(row), row).not.toBeNull();
    for (const row of [
      'Somebody typed these words',
      'A boat',
      'Do it again',
      'Am I the one who typed it',
      'E is a letter and so is A',
      'Go',
      'Bad weather',
      'Dad and Mom and Ed',
      '',
      '----',
    ])
      expect(chords(row), row).toBeNull();
  });

  it('keeps every way of writing a chord', () => {
    expect(chords('A♭maj7  G♯m  Cm7/B♭  E7#9  Dsus4  G+  Bdim  C°  Fmaj7')).toEqual([
      'Abmaj7',
      'G#m',
      'Cm7/Bb',
      'E7#9',
      'Dsus4',
      'G+',
      'Bdim',
      'C°',
      'Fmaj7',
    ]);
    expect(chords('Am-F-C-G')).toEqual(['Am', 'F', 'C', 'G']);
    expect(chords('Am→F→C')).toEqual(['Am', 'F', 'C']);
    expect(chords('G-D')).toEqual(['G', 'D']);
    // Here the stroke belongs to the chord.
    expect(chords('A-7  D7')).toEqual(['A-7', 'D7']);
    expect(chords('G  N.C.  D')).toEqual(['G', null, 'D']);
    expect(chordIn('(Am7)*')).toBe('Am7');
    expect(chordIn('C(add9)')).toBe('C(add9)');
    expect(chordIn('Hello')).toBeNull();
  });

  it('is played as often as it says', () => {
    for (const row of ['G D x3', 'G D (x3)', 'G D 3x', '(G D) x 3', 'x3 G D']) {
      const read = readChordRow(row)!;
      expect(read.times, row).toBe(3);
      expect(
        read.chords.map(({ symbol }) => symbol),
        row,
      ).toEqual(['G', 'D']);
    }
    expect(readChordRow('G D')!.times).toBe(1);
  });

  it('leaves out what is said about it, and says what it could not read', () => {
    expect(chords('G  D  (let ring)')).toEqual(['G', 'D']);
    expect(chords('G  D  Em  hold')).toEqual(['G', 'D', 'Em']);
    const odd = readChordRow('G  G7x  C')!;
    expect(odd.unread).toEqual(['G7x']);
    expect(odd.chords).toHaveLength(2);
    // One word more, for a sign that was meant as a chord is one as well.
    expect(readChordRow('G  G7x  C  slowly')!.unread).toEqual(['G7x']);
  });

  it('knows its bars where strokes stand between them', () => {
    const bars = (row: string) => readChordRow(row)!.bars;
    expect(bars('| G | C D | Em |')).toEqual([[0], [1, 2], [3]]);
    expect(bars('G | C | D')).toEqual([[0], [1], [2]]);
    expect(bars('|G|C|')).toEqual([[0], [1]]);
    expect(bars('||: G . . C | D / / / :||')).toEqual([
      [0, null, null, 1],
      [2, null, null, null],
    ]);
    // A bar like the one before it, and one in which the chord goes on.
    expect(bars('| G C | % | D |  | G |')).toEqual([[0, 1], [2, 3], [4], [null], [5]]);
    expect(chords('| G C | % |')).toEqual(['G', 'C', 'G', 'C']);
    expect(bars('G  D')).toBeNull();
  });

  it('counts the strokes after a chord as its beats', () => {
    // (Before the first chord there is nothing that a stroke could make longer.)
    expect(readChordRow('/ G D C')!.beats).toBeNull();
    expect(readChordRow('G / / /  C /  D /')!.beats).toEqual([4, 2, 2]);
    expect(readChordRow('G /// C ///')!.beats).toEqual([4, 4]);
    expect(readChordRow('G  C/E  D')!.beats).toBeNull();
  });
});

describe('a chord sheet', () => {
  it('puts each chord over the syllable it comes on', () => {
    const sheet = readSheet(
      [
        '[Verse 1]',
        'G            C',
        'Somebody typed these words',
        '     D            G',
        'And nobody has sung them',
        '',
        '[Chorus]',
        'Em       C      G  D',
        'Type and type again',
      ].join('\n'),
    );
    expect(told(sheet)).toEqual([
      ['Verse 1', '[G]Somebody type[C]d these words', 'And n[D]obody has sun[G]g them'],
      ['Chorus', '[Em]Type and [C]type ag[G]ain[D]'],
    ]);
  });

  it('counts the chords that come before the first word, and after the last one', () => {
    const [part] = readSheet('G   C        D     G\n    Late it comes').parts;
    expect(part!.lines[0]).toMatchObject({ words: 'Late it comes' });
    expect(part!.lines[0]!.chords.map(({ at }) => at)).toEqual([-4, 0, 9, 15]);
    // Four chords in one piece stand where their names do.
    expect(readChordRow('  Am-F-C-G')!.chords.map(({ at }) => at)).toEqual([2, 5, 7, 9]);
  });

  it('reads what programs write: chords in brackets between the words', () => {
    const sheet = readSheet(
      [
        '{title: Made of Air}',
        '{artist: Nobody}',
        '{key: G}',
        '{tempo: 96}',
        '{time: 3/4}',
        '{capo: 2}',
        '{comment: Verse 1}',
        '[G]Nothing is [C]made of [D7]air',
        '',
        '{soc}',
        'It is [Em]typed, it is [C]typed',
        '{eoc}',
        '# a remark',
      ].join('\n'),
    );
    expect(sheet).toMatchObject({
      ...{ title: 'Made of Air', by: 'Nobody', key: 'G', tempo: 96, capo: 2 },
      meter: { num: 3, den: 4 },
    });
    expect(told(sheet).slice(0, 2)).toEqual([
      ['Verse 1', '[G]Nothing is [C]made of [D7]air'],
      ['Chorus', 'It is [Em]typed, it is [C]typed'],
    ]);
    // What is sung in round brackets is sung, and a chord in them is a chord.
    expect(told(readSheet('[G]Typed (oh yes) and (D)typed (again)'))).toEqual([
      ['', '[G]Typed (oh yes) and [D]typed (again)'],
    ]);
    // Tablature in a box of its own, and what comes after it.
    const boxed = readSheet('[G]Typed\n{sot}\nD  A  D  G\n{eot}\n[C]again');
    expect(told(boxed)).toEqual([['', '[G]Typed', '[C]again']]);
    // What cannot be read is told with its row.
    expect(readSheet('la [G]la\n[G7x]lo [C]la').unread).toEqual([{ row: 2, text: 'G7x' }]);
  });

  it('knows what is said about the whole song, in one row or in several', () => {
    const facts = (text: string) => {
      const { key, capo, tempo, meter } = readSheet(`${text}\nG  C\nTyped again`);
      return [key, capo, tempo, meter && `${meter.num}/${meter.den}`];
    };
    expect(facts('Capo 3    Key: Em    120 bpm')).toEqual(['Em', 3, 120, null]);
    expect(facts('Capo on 2nd fret')).toEqual(['', 2, null, null]);
    expect(facts('Capo: 4th fret\nKey of Bb\nTempo = 88\n6/8')).toEqual(['Bb', 4, 88, '6/8']);
    expect(facts('Original key: F#m, No capo')).toEqual(['F#m', 0, null, null]);
    expect(facts('Tuning: E A D G B E')).toEqual(['', 0, null, null]);
    expect(facts('Capo 3  Key: G')).toEqual(['G', 3, null, null]);
    expect(facts('96 bpm')).toEqual(['', 0, 96, null]);
    expect(facts('= 120 bpm\n4/4')).toEqual(['', 0, 120, '4/4']);
    // No bar has no beats in it, or a hundred.
    for (const no of ['0/4', '99/8', '3/7']) expect(facts(`Time: ${no}`)[3], no).toBeNull();
    // As the pages of the well-known site are called.
    const { title, by, parts } = readSheet(
      'Harbour Song Chords by The Nobodies\n\nG  C\nTyped again',
    );
    expect([title, by, parts.length]).toEqual(['Harbour Song', 'The Nobodies', 1]);
    // Songs may be about keys and time, too.
    expect(told(readSheet('G  C\nKey to nothing at all\nD\nTime after a time'))[0]).toHaveLength(3);
  });

  it('knows the beginning of a part in all its ways', () => {
    const names = (rows: string[]) =>
      readSheet(rows.map((row) => `${row}\nG  C\nTyped again`).join('\n')).parts.map(
        ({ name }) => name,
      );
    expect(
      names([
        '[Intro]',
        'Verse 1:',
        'CHORUS',
        '(Bridge)',
        'Pre-Chorus',
        'Guitar solo',
        'Verse II',
        'Outro -',
        '[Riff on two strings]',
      ]),
    ).toEqual([
      'Intro',
      'Verse 1',
      'CHORUS',
      'Bridge',
      'Pre-Chorus',
      'Guitar solo',
      'Verse II',
      'Outro',
      'Riff on two strings',
    ]);
    const all = readSheet('Intro: G D Em C\n\n[Solo] | Am | F |\nVerse\nG\nTyped');
    const struck = all.parts.map(({ name, lines }) => [
      name,
      lines.flatMap(({ chords: its }) => its.map(({ symbol }) => symbol)).join(' '),
    ]);
    expect(struck).toEqual([
      ['Intro', 'G D Em C'],
      ['Solo', 'Am F'],
      ['Verse', 'G'],
    ]);
    // How often is said about the chords, or about the part.
    const often = (text: string) =>
      readSheet(text).parts.flatMap(({ lines }) =>
        lines.map((line) => line.chords.map(({ symbol }) => symbol).join(' ')),
      );
    expect(often('[Intro] G D x2')).toEqual(['G D', 'G D']);
    expect(often('[Intro] x2\nG D')).toEqual(['G D', 'G D']);
    // What says how to play is no part.
    expect(told(readSheet('(softly) G  D\nla lo la lo la lo'))).toEqual([
      ['', 'la lo la [G]lo [D]la lo'],
    ]);
    // A line that is sung may begin like one.
    const sung = ['Bridge over nothing at all', 'Break it and type it', 'End of the line'];
    for (const words of sung)
      expect(readSheet(`G  C\n${words}`).parts, words).toMatchObject([{ lines: [{ words }] }]);
    expect(plainName('Verse 2')).toBe('verse');
    expect(plainName('Last Chorus')).toBe('chorus');
    expect(plainName('Verse II')).toBe('verse');
  });

  it('plays a part again where only its name stands, and as often as it says', () => {
    const text = [
      ...['[Verse 1]', 'G  C', 'Typed once'],
      ...['[Chorus]', 'D  G', 'Typed by all'],
      ...['[Verse 2]', 'G  C', 'Typed twice'],
      ...['[Chorus]', '', '[Outro] x3', 'G  D'],
    ].join('\n');
    const { parts } = readSheet(text);
    expect(parts.map(({ name }) => name)).toEqual([
      'Verse 1',
      'Chorus',
      'Verse 2',
      'Chorus',
      'Outro',
    ]);
    expect(parts[3]!.lines).toEqual(parts[1]!.lines);
    expect(parts[4]!.lines).toHaveLength(3);
    expect(readSheet('[Intro]\nG D x2\n').parts[0]!.lines).toHaveLength(2);
  });

  it('puts the words of a second verse over the chords of the first', () => {
    const text =
      '[Verse 1]\nG      C\nTyped again\nD\nand again\n\n[Verse 2]\nTyped a third time\nand a fourth';
    const [first, second] = readSheet(text).parts;
    expect(second!.lines.map(({ words }) => words)).toEqual(['Typed a third time', 'and a fourth']);
    expect(second!.lines.map(({ chords }) => chords.map(({ symbol }) => symbol))).toEqual(
      first!.lines.map(({ chords }) => chords.map(({ symbol }) => symbol)),
    );
    // Its second chord moves along with the length of the line: 7 of 11 letters are 11 of 18.
    expect(second!.lines[0]!.chords[1]!.at).toBe(11);
    // Where a row has nothing but chords, they stand over other words as they stood there.
    const played = readSheet('[Verse 1]\nG    D\n\n[Verse 2]\nTyped a third time').parts[1]!;
    expect(played.lines[0]!.chords.map(({ at }) => at)).toEqual([0, 5]);
    // What is only spoken belongs to a song if it has a name, and has no chords where none came before it.
    const spoken = 'Nobody plays here\nnobody at all';
    const verse = 'G  C\nTyped again';
    expect(told(readSheet(`[Verse]\n${verse}\n\n[Spoken]\n${spoken}\n\n[Verse]`))).toEqual([
      ['Verse', '[G]Typ[C]ed again'],
      ['Spoken', 'Nobody plays here', 'nobody at all'],
      ['Verse', '[G]Typ[C]ed again'],
    ]);
    expect(told(readSheet(`${verse}\n\n${spoken}\n\n${verse}\n${verse}\n${verse}`))).toEqual([
      ['', '[G]Typ[C]ed again'],
      ['', '[G]Typ[C]ed again', '[G]Typ[C]ed again', '[G]Typ[C]ed again'],
    ]);
  });

  it('takes paragraphs for parts where none has a name, but not rows with room between them', () => {
    const verse = ['G  C', 'Typed again', 'D  G', 'and again'];
    expect(readSheet([...verse, '', ...verse, '', ...verse].join('\n')).parts).toHaveLength(3);
    const wide = readSheet(verse.flatMap((row, i) => (i % 2 ? [row, ''] : [row])).join('\n'));
    expect(wide.parts).toHaveLength(1);
    expect(wide.parts[0]!.lines).toHaveLength(2);
    // One line by itself, and then a verse: these are two parts.
    expect(readSheet(['G  C', '', ...verse].join('\n')).parts).toHaveLength(2);
  });

  it('leaves out greetings, tablature and what is said at the end', () => {
    const text = [
      ...['Hello, I typed this by ear.', 'Tell me what is wrong.', ''],
      ...['G  C', 'Typed again', 'D  G', 'and again', ''],
      ...['e|---0---2---3---|', 'B|---1---3---0---|', 'G|---0---2---0---|', ''],
      ...['Have fun with it!'],
    ].join('\n');
    expect(told(readSheet(text))).toEqual([['', '[G]Typ[C]ed again', '[D]and[G] again']]);
    // Also under the name of a part.
    expect(told(readSheet('[Verse]\nG  C\nTyped again\n\nHave fun with it!'))).toEqual([
      ['Verse', '[G]Typ[C]ed again'],
    ]);
  });
  it('takes what is said about the whole song for nothing that is sung', () => {
    const { parts, key, capo } = readSheet('Capo 2, key G\nG  C\nTyped again');
    expect(parts.flatMap(({ lines }) => lines.map(({ words }) => words))).toEqual(['Typed again']);
    expect([key, capo]).toEqual(['G', 2]);
    expect(readSheet('Time: 2/2\nG  C\nTyped again').meter).toEqual({ num: 2, den: 2 });
  });
  it('says in which row it could not read something', () => {
    const { unread } = readSheet('G  D\nla la\n\nC  G7x  G\nlo lo lo\n[Em]la [D9x]lo');
    expect(unread).toEqual([
      { row: 4, text: 'G7x' },
      { row: 6, text: 'D9x' },
    ]);
  });

  it('reads German names of chords, where an H says that they are', () => {
    expect(told(readSheet('Hm  G  B\nGetippt')).flat()).toEqual(['', '[Bm]Geti[G]ppt[Bb]']);
    expect(told(readSheet('Bm  G  B\nGetippt')).flat()).toEqual(['', '[Bm]Geti[G]ppt[B]']);
  });

  it('does not fall over anything', () => {
    for (const text of [
      '',
      '\n\n',
      '[]',
      '{}',
      '[Verse]',
      '| |',
      '%',
      '[G',
      '(((',
      'x2',
      '{title}',
      '‖:',
      'G x99',
    ])
      expect(() => readSheet(text), JSON.stringify(text)).not.toThrow();
    expect(readSheet('').parts).toEqual([]);
    expect(readSheet('G x99').parts[0]!.lines.length).toBeLessThan(20);
  });
});

describe('every hit, written down as people do it', () => {
  const HITS = readBook(readFileSync('borrowed/billboard/charts.txt', 'utf8')).map(chartOf);
  const WORDS =
    'typed over and under a table of nothing by somebody else on a day like any other'.split(' ');

  /** The chords of a line as they are struck, one after the other, none of them twice in a row. */
  const lines = HITS.map((hit) => {
    const bars = barsOf(hit);
    return hit.parts.map((part, p) => ({
      name: part.name,
      lines: part.lines.map((_, l) =>
        bars
          .filter((bar) => bar.part === p && bar.line === l)
          .flatMap(({ spans }) => spans.map(({ symbol }) => symbol))
          .filter((symbol, i, all) => symbol !== all[i - 1]),
      ),
    }));
  });
  /** Each in its own way of writing, and what comes out of it again. */
  const ways: Record<string, (chords: (string | null)[], i: number) => string> = {
    'over the words': (chords, i) => {
      let [over, under] = ['', ''];
      chords.forEach((symbol, k) => {
        const name = symbol ?? 'N.C.';
        const word = WORDS[(i + k) % WORDS.length]!;
        const room = Math.max(name.length, word.length) + 1;
        over += name.padEnd(room);
        under += word.padEnd(room);
      });
      return `${over}\n${under}`;
    },
    'between the words': (chords, i) =>
      chords.map((symbol, k) => `[${symbol ?? 'N.C.'}]${WORDS[(i + k) % WORDS.length]}`).join(' '),
    'in bars': (chords) => `| ${chords.map((symbol) => symbol ?? 'N.C.').join(' | ')} |`,
  };
  for (const [way, write] of Object.entries(ways))
    it(`comes back chord by chord, written ${way}`, () => {
      const wrong: string[] = [];
      lines.forEach((parts, h) => {
        const text = parts
          .map((part) => [`[${part.name}]`, ...part.lines.map(write)].join('\n'))
          .join('\n\n');
        const sheet = readSheet(text);
        const back = sheet.parts.map((part) =>
          part.lines.map((line) => line.chords.map(({ symbol }) => symbol)),
        );
        const should = parts.map((part) => part.lines);
        if (JSON.stringify(back) !== JSON.stringify(should) || sheet.unread.length > 0)
          wrong.push(`${HITS[h]!.id}: ${sheet.unread.map(({ text: one }) => one).join(' ')}`);
      });
      expect(wrong).toEqual([]);
    });
});
