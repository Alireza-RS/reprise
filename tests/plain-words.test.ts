import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readGlossary } from '../src/engine/words/plain';
import { remarksIn, rowsOf } from '../src/engine/words/rows';

// The words over the notes in plain English: the list of them, and how its
// words are put together.

const LIST = readFileSync('src/content/words.txt', 'utf8');
const glossary = readGlossary(LIST);
const means = (words: string) => {
  const plain = glossary(words);
  return plain.kind === 'plain' ? plain.means : plain.kind;
};

describe('the words over the notes', () => {
  it('are put into plain English, also where they are put together', () => {
    const said: Record<string, string> = {
      Andante: 'At a walking pace',
      'rit.': 'Slowing down',
      'poco rit.': 'Slowing down a little',
      'rit. molto': 'Slowing down a lot',
      'poco a poco accelerando': 'Speeding up little by little',
      'Allegro ma non troppo': 'Not too fast',
      'Fröhlich doch nicht geschwind': 'Cheerful, but not fast',
      'più lento': 'Slower',
      'Un poco più lento': 'A little slower',
      'sempre staccato': 'Short and apart all the time',
      'senza rallentare': 'Without slowing down',
      'sehr langsam': 'Very slow',
      'Etwas langsamer': 'A little slower',
      'Nicht zu schnell': 'Not too fast',
      'Un peu plus vite': 'A little faster',
      'très doux': 'Very soft and gentle',
      'Tempo di Valse': 'At the speed of a waltz',
      'a tempo': 'Back to speed',
      'a Tempo 1º': 'Back to the first speed',
      'con sordino': 'With the mute',
    };
    expect(Object.fromEntries(Object.keys(said).map((words) => [words, means(words)]))).toEqual(
      said,
    );
  });

  it('are left alone where they are English, and never guessed at', () => {
    expect(means('With a hushed voice')).toBe('english');
    expect(means('Xyzzyllo')).toBe('unknown');
    // (It is German for "almost".)
    expect(means('Fast')).toBe('english');
    // Of an English sentence only what is not English is explained.
    expect(means('Fast, molto vivace')).toBe('Very lively and fast');
  });

  it('say what to do, and in which language they are', () => {
    expect(glossary('dolce')).toEqual({
      kind: 'plain',
      language: 'it',
      means: 'Sweetly',
      does: ['Gentle and soft, with nothing hard in the sound.'],
    });
    expect(glossary('Andante très expressif')).toMatchObject({ language: null });
  });

  it('have a list without a slip in it', () => {
    let isBegun = false;
    for (const line of LIST.split('\n')) {
      if (/^== \S+$/.test(line)) isBegun = true;
      if (!line || /^(#|== )/.test(line)) continue;
      const [forms = '', meaning = '', does = '', more, ...rest] = line
        .split('|')
        .map((part) => part.trim());
      expect(isBegun && rest.length === 0 && forms.length > 0, line).toBe(true);
      expect(meaning, line).toMatch(/^([acvnpPydkoim] \S|[tjwxeE]($| ))/);
      if (does) expect(does, line).toMatch(/^[A-Z“(].*[.?!…”)]$/);
      if (more !== undefined) expect(more, line).toMatch(/^\S/);
      // One dash is a word, and this list is to be read by eye.
      expect(line).not.toMatch(/[—–]/);
    }
  });
});

describe('the list under the notes', () => {
  it('has each meaning once, in the order in which it is come to', () => {
    const texts = ['A, Allegro', 'rit.', 'a tempo, dolce', 'ritardando', 'Presto, ma non troppo'];
    const { rows, of, unknown } = rowsOf([...texts, 'Xyzzyllo', 'Fast'], glossary);
    expect(rows.map(({ words }) => words.join(' / '))).toEqual([
      'Allegro',
      'A',
      'rit. / ritardando',
      'a tempo',
      'dolce',
      'Presto, ma non troppo',
    ]);
    expect(of).toEqual([[0, 1], [2], [3, 4], [2], [5], [], []]);
    expect(unknown).toEqual(['Xyzzyllo']);
  });

  it('keeps together what belongs together', () => {
    expect(remarksIn('Lento, e molto cantabile, Solo')).toEqual([
      'Lento, e molto cantabile',
      'Solo',
    ]);
  });
});
